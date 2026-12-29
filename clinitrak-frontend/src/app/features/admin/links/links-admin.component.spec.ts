import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TenantLinksService } from '../../../core/services/tenant-links.service';
import { LinksAdminComponent } from './links-admin.component';

describe('LinksAdminComponent', () => {
  let http: HttpTestingController;
  function create(initial: string | null = null) {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    const f = TestBed.createComponent(LinksAdminComponent);
    f.detectChanges();
    http.expectOne(r => r.method === 'GET').flush({ dataCollectUrl: initial });
    f.detectChanges();
    return { f, c: f.componentInstance, el: f.nativeElement as HTMLElement, links: TestBed.inject(TenantLinksService) };
  }

  it('affiche l\'adresse enregistrée et met le menu à jour après enregistrement', () => {
    const { c, links, f, el } = create('https://old.example.be');
    expect((el.querySelector('#dc-url') as HTMLInputElement).value).toBe('https://old.example.be');
    c.value.set('https://new.example.be');
    c.save();
    http.expectOne(r => r.method === 'PUT').flush({ dataCollectUrl: 'https://new.example.be' });
    f.detectChanges();
    expect(links.dataCollectUrl()).toBe('https://new.example.be');
    expect(el.querySelector('[data-testid="notice"]')).not.toBeNull();
  });

  it('efface le lien', () => {
    const { c, links } = create('https://old.example.be');
    c.clear();
    const r = http.expectOne(x => x.method === 'PUT');
    expect(r.request.body).toEqual({ dataCollectUrl: null });
    r.flush({ dataCollectUrl: null });
    expect(links.dataCollectUrl()).toBeNull();
    expect(c.value()).toBe('');
  });

  it('affiche le détail du refus du serveur et conserve la saisie', () => {
    const { c, f, el } = create();
    c.value.set('http://evil.example');
    c.save();
    http.expectOne(r => r.method === 'PUT').flush({ detail: 'Adresse refusée : https exigé' }, { status: 400, statusText: 'Bad Request' });
    f.detectChanges();
    expect(el.querySelector('[data-testid="error"]')?.textContent).toContain('https exigé');
    expect(c.value()).toBe('http://evil.example');
  });
});
