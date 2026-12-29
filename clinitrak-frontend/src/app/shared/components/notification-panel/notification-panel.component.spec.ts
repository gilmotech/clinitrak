import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { Notification, NotificationType } from '../../../core/models/notification.model';
import { NotificationService } from '../../../core/services/notification.service';
import { NotificationPanelComponent } from './notification-panel.component';

function notif(n: number, over: Partial<Notification> = {}): Notification {
  return { id: `n${n}`, type: NotificationType.SYSTEM, subject: `Sujet ${n}`, message: `Texte ${n}`, read: false, createdAt: new Date().toISOString(), ...over };
}

describe('NotificationPanelComponent', () => {
  /** Utilise le vrai service (signaux) avec ses méthodes réseau remplacées. */
  function mount(list: Notification[] | 'error', unread?: number) {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    const svc = TestBed.inject(NotificationService);
    spyOn(svc, 'connectToStream');
    spyOn(svc, 'closeStream');
    spyOn(svc, 'getMyNotifications').and.returnValue(list === 'error'
      ? throwError(() => ({ status: 500 }))
      : of({ content: list, totalElements: list.length, totalPages: 1, number: 0, size: 10, first: true, last: true }));
    spyOn(svc, 'getUnreadCount').and.returnValue(of({ count: unread ?? (list === 'error' ? 0 : list.filter(n => !n.read).length) }));
    spyOn(svc, 'markAsRead').and.returnValue(of(undefined));
    spyOn(svc, 'markAllAsRead').and.returnValue(of(undefined));
    const f = TestBed.createComponent(NotificationPanelComponent);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    const open = () => { (el.querySelector('[data-testid="bell"]') as HTMLButtonElement).click(); f.detectChanges(); };
    
    return { f, el, svc, open, c: f.componentInstance };
  }

  it('affiche le badge avec le compteur exact de non lues (99+ au-delà)', () => {
    const { el } = mount([notif(1), notif(2, { read: true })], 12);
    expect(el.querySelector('[data-testid="badge"]')?.textContent?.trim()).toBe('12');
    TestBed.resetTestingModule();
    expect(mount([notif(1)], 150).el.querySelector('[data-testid="badge"]')?.textContent?.trim()).toBe('99+');
  });

  it('liste titre, extrait, date relative et point non lu à l\'ouverture', () => {
    const { el, open } = mount([notif(1), notif(2, { read: true })]);
    open();
    const items = document.body.querySelectorAll('[data-testid="item"]');
    expect(items.length).toBe(2);
    expect(items[0].textContent).toContain('Sujet 1');
    expect(items[0].textContent).toContain('Texte 1');
    expect(items[0].textContent).toContain('à l\'instant');
    expect(items[0].querySelector('[data-testid="unread-dot"]')).not.toBeNull();
    expect(items[1].querySelector('[data-testid="unread-dot"]')).toBeNull();
  });

  it('un clic marque comme lue et ouvre la cible interne', () => {
    const { f, svc, open } = mount([notif(1, { targetUrl: '/studies/42' })]);
    const nav = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    open();
    (document.body.querySelector('[data-testid="item"]') as HTMLButtonElement).click();
    f.detectChanges();
    expect(svc.markAsRead).toHaveBeenCalledWith('n1');
    expect(svc.notifications()[0].read).toBeTrue();
    expect(nav).toHaveBeenCalledWith('/studies/42');
  });

  it('n\'ouvre pas une cible externe ou absente', () => {
    const { el, open } = mount([notif(1, { targetUrl: 'https://evil.example' }), notif(2)]);
    const nav = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    open();
    (document.body.querySelectorAll('[data-testid="item"]')[0] as HTMLButtonElement).click();
    (document.body.querySelectorAll('[data-testid="item"]')[1] as HTMLButtonElement).click();
    expect(nav).not.toHaveBeenCalled();
  });

  it('« Tout marquer comme lu » vide le compteur', () => {
    const { f, el, svc, open } = mount([notif(1), notif(2)]);
    open();
    (Array.from(document.body.querySelectorAll('button')).find(b => b.textContent?.includes('Tout marquer comme lu')) as HTMLButtonElement).click();
    f.detectChanges();
    expect(svc.markAllAsRead).toHaveBeenCalled();
    expect(svc.unreadCount()).toBe(0);
    expect(el.querySelector('[data-testid="badge"]')).toBeNull();
  });

  it('état vide, état d\'erreur avec réessai et lien « Voir tout »', () => {
    const empty = mount([]);
    empty.open();
    expect(document.body.querySelector('[data-testid="empty"]')).not.toBeNull();
    expect(document.body.querySelector('a[href="/notifications"]')?.textContent).toContain('Voir tout');
    TestBed.resetTestingModule();
    const err = mount('error');
    err.open();
    expect(document.body.querySelector('[data-testid="error"]')?.textContent).toContain('Impossible de charger');
  });

  it('se ferme avec Échap', () => {
    const { f, el, open } = mount([notif(1)]);
    open();
    (document.body.querySelector('[data-testid="panel"]') as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    f.detectChanges();
    expect(document.body.querySelector('[data-testid="panel"]')).toBeNull();
  });
});
