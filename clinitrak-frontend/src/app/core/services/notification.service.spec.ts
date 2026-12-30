import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { Notification, NotificationType } from '../models/notification.model';
import { clearAuthState, setAuthenticated, updateAccessToken } from '../store/auth.store';
import { AuthTokens } from '../models/user.model';
import { AuthService } from './auth.service';
import { NOTIFICATION_FETCH, NOTIFICATION_SLEEP, NotificationService, STREAM_BACKOFF_BASE_MS } from './notification.service';

/** Flux SSE contrôlé par le test. */
class FakeStream {
  private controller!: ReadableStreamDefaultController<Uint8Array>;
  readonly body = new ReadableStream<Uint8Array>({ start: c => (this.controller = c) });
  send(text: string): void { this.controller.enqueue(new TextEncoder().encode(text)); }
  end(): void { this.controller.close(); }
}

const tick = () => new Promise<void>(r => setTimeout(r, 0));
async function settle(): Promise<void> { for (let i = 0; i < 6; i++) { await tick(); } }

function notif(id: string, read = false): Notification {
  return { id, type: NotificationType.SYSTEM, subject: 's', message: 'm', read, createdAt: '2026-01-01T00:00:00' };
}

describe('NotificationService (flux temps réel)', () => {
  let calls: { url: string; init: RequestInit }[];
  let streams: FakeStream[];
  let responses: (() => Response | Promise<Response>)[];
  let sleeps: number[];
  let auth: jasmine.SpyObj<AuthService>;
  let svc: NotificationService;
  let http: HttpTestingController;

  function login(token = 'tok1') {
    setAuthenticated({ id: 'u', email: 'a@b.c', firstName: '', lastName: '', tenantId: 't', roles: [], displayName: '' } as never, token, 'r');
  }
  const okStream = () => () => { const s = new FakeStream(); streams.push(s); return new Response(s.body, { status: 200 }); };

  beforeEach(() => {
    calls = []; streams = []; responses = []; sleeps = [];
    auth = jasmine.createSpyObj<AuthService>('AuthService', ['refreshToken']);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: AuthService, useValue: auth },
        { provide: NOTIFICATION_FETCH, useValue: (url: string, init: RequestInit) => {
          calls.push({ url, init });
          const next = responses.shift();
          if (!next) { return new Promise(() => undefined); }   // plus de réponse prévue : la connexion reste en attente
          return Promise.resolve(next());
        } },
        { provide: NOTIFICATION_SLEEP, useValue: (ms: number) => { sleeps.push(ms); return Promise.resolve(); } },
      ],
    });
    svc = TestBed.inject(NotificationService);
    http = TestBed.inject(HttpTestingController);
    login();
  });

  afterEach(() => { svc.closeStream(); clearAuthState(); });

  it('ouvre le flux avec le jeton en en-tête, sans jeton ni userId dans l\'URL, et reçoit une notification', async () => {
    responses.push(okStream());
    svc.connectToStream();
    await settle();
    expect(calls[0].url).toMatch(/\/v1\/notifications\/stream$/);
    expect(calls[0].url).not.toContain('userId');
    expect(calls[0].url).not.toContain('tok1');
    expect((calls[0].init.headers as Record<string, string>)['Authorization']).toBe('Bearer tok1');
    expect(svc.streamOpen()).toBeTrue();
    streams[0].send('data: ' + JSON.stringify(notif('n1')) + '\n\n');
    await settle();
    expect(svc.notifications().map(n => n.id)).toEqual(['n1']);
    expect(svc.unreadCount()).toBe(1);
    streams[0].send(': ping\n\ndata: pas-du-json\n\ndata: ' + JSON.stringify(notif('n1')) + '\n\n');
    await settle();
    expect(svc.notifications().length).toBe(1);
  });

  it('un événement en texte brut recharge la liste et le compteur depuis le serveur ; CONNECTED est ignoré', async () => {
    responses.push(okStream());
    svc.connectToStream();
    await settle();
    streams[0].send('event:CONNECTED\ndata: Connexion SSE établie\n\n');
    await settle();
    http.expectNone(r => r.url.includes('/v1/notifications/my'));
    streams[0].send('id:abc\nevent:SYSTEM_ALERT\ndata: Sujet seul\n\n');
    await settle();
    const my = http.expectOne(r => r.url.includes('/v1/notifications/my'));
    const count = http.expectOne(r => r.url.includes('/v1/notifications/unread-count'));
    my.flush({ content: [notif('n9')], totalElements: 1, totalPages: 1, number: 0, size: 10, first: true, last: true });
    count.flush({ count: 3 });
    expect(svc.notifications().map(n => n.id)).toEqual(['n9']);
    expect(svc.unreadCount()).toBe(3);
  });

  it('reconnecte après une coupure (fermeture serveur) avec une attente courte', async () => {
    responses.push(okStream(), okStream());
    svc.connectToStream();
    await settle();
    streams[0].end();
    await settle();
    expect(sleeps).toContain(STREAM_BACKOFF_BASE_MS);
    expect(calls.length).toBe(2);
    expect(svc.streamOpen()).toBeTrue();
  });

  it('attente progressive après des échecs répétés, remise à zéro après une connexion réussie', async () => {
    responses.push(() => { throw new Error('réseau'); }, () => { throw new Error('réseau'); }, okStream());
    svc.connectToStream();
    await settle();
    expect(sleeps.slice(0, 2)).toEqual([STREAM_BACKOFF_BASE_MS, STREAM_BACKOFF_BASE_MS * 2]);
    expect(svc.streamOpen()).toBeTrue();
  });

  it('sur 401 rafraîchit le jeton puis rouvre le flux avec le nouveau', async () => {
    responses.push(() => new Response(null, { status: 401 }), okStream());
    auth.refreshToken.and.callFake(() => { updateAccessToken('tok2'); return of({ accessToken: 'tok2' } as unknown as AuthTokens); });
    svc.connectToStream();
    await settle();
    TestBed.tick();
    await settle();
    expect(auth.refreshToken).toHaveBeenCalled();
    const last = calls[calls.length - 1];
    expect((last.init.headers as Record<string, string>)['Authorization']).toBe('Bearer tok2');
    expect(svc.streamOpen()).toBeTrue();
  });

  it('rouvre le flux quand le jeton est rafraîchi ailleurs', async () => {
    responses.push(okStream(), okStream());
    svc.connectToStream();
    await settle();
    updateAccessToken('tok3');
    TestBed.tick();
    await settle();
    expect(calls.length).toBe(2);
    expect((calls[1].init.headers as Record<string, string>)['Authorization']).toBe('Bearer tok3');
  });

  it('se ferme à la déconnexion et à closeStream, sans reconnecter', async () => {
    responses.push(okStream());
    svc.connectToStream();
    await settle();
    clearAuthState();
    TestBed.tick();
    await settle();
    expect(svc.streamOpen()).toBeFalse();
    expect(calls.length).toBe(1);
    login();
    responses.push(okStream());
    svc.connectToStream();
    await settle();
    svc.closeStream();
    await settle();
    expect(svc.streamOpen()).toBeFalse();
  });

  it('sondage de secours de /unread-count toutes les 60 s tant que le flux n\'est pas ouvert', () => {
    jasmine.clock().install();
    try {
      svc.connectToStream();   // aucune réponse prévue : le flux reste fermé
      jasmine.clock().tick(60_000);
      http.expectOne(r => r.url.endsWith('/unread-count')).flush({ count: 4 });
      expect(svc.unreadCount()).toBe(4);
    } finally {
      svc.closeStream();
      jasmine.clock().uninstall();
    }
  });
});
