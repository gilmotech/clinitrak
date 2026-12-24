import { ComponentFixture, TestBed } from '@angular/core/testing';
import { StudyStatusBadgeComponent } from './study-status-badge.component';
import { StudyStatus } from '../../../core/models/study.model';

describe('StudyStatusBadgeComponent', () => {
  let fixture: ComponentFixture<StudyStatusBadgeComponent>;

  beforeEach(() => {
    fixture = TestBed.createComponent(StudyStatusBadgeComponent);
  });

  it('affiche le libellé français du statut', () => {
    fixture.componentRef.setInput('status', StudyStatus.ONGOING);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('En cours');
  });

  it('change de libellé avec le statut', () => {
    fixture.componentRef.setInput('status', StudyStatus.WITHDRAWN);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Retiré');
  });
});
