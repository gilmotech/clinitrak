import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { Notification, NotificationType, navigableTarget } from '../../core/models/notification.model';
import { NotificationService } from '../../core/services/notification.service';
import { NotificationsComponent } from './notifications.component';

function notif(id: string, targetUrl?: string | null): Notification {
  return { id, type: NotificationType.SYSTEM, subject: 's' + id, message: 'm', read: false, createdAt: '2026-01-01T00:00:00', targetUrl };
}

describe('navigableTarget', () => {
  it('accepte un chemin interne, refuse le reste', () => {
    expect(navigableTarget('/studies/1')).toBe('/studies/1');
    expect(navigableTarget('//evil.example')).toBeNull();
    expect(navigableTarget('https://evil.example')).toBeNull();
    expect(navigableTarget('javascript:alert(1)')).toBeNull();
    expect(navigableTarget(null)).toBeNull();
  });
});

describe('NotificationsComponent : cible', () => {
  function create(list: Notification[]) {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), provideNoopAnimations()] });
    const svc = TestBed.inject(NotificationService);
    spyOn(svc, 'getMyNotifications').and.returnValue(of({ content: list, totalElements: list.length, totalPages: 1, number: 0, size: 20, first: true, last: true }));
    spyOn(svc, 'markAsRead').and.returnValue(of(undefined));
    const nav = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    const f = TestBed.createComponent(NotificationsComponent);
    f.detectChanges();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { c: f.componentInstance as any, svc, nav };
  }

  it('marque comme lue et ouvre une cible interne', () => {
    const { c, svc, nav } = create([notif('1', '/ethics/5')]);
    c.onMarkAsRead(svc.notifications()[0]);
    expect(svc.markAsRead).toHaveBeenCalledWith('1');
    expect(nav).toHaveBeenCalledWith('/ethics/5');
  });

  it('cible absente ou externe : seulement marquée comme lue', () => {
    const { c, svc, nav } = create([notif('1', 'https://x.example'), notif('2')]);
    c.onMarkAsRead(svc.notifications()[0]);
    c.onMarkAsRead(svc.notifications()[1]);
    expect(nav).not.toHaveBeenCalled();
    expect(svc.markAsRead).toHaveBeenCalledTimes(2);
  });
});
