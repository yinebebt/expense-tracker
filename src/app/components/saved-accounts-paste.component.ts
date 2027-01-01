import { Component, computed, inject, signal } from '@angular/core';
import { IonButton, IonContent, IonIcon, ModalController } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { close } from 'ionicons/icons';
import { parseList } from '../models/saved-account';
import { SavedAccountsService } from '../services/saved-accounts.service';

/** Saves a whole list of account numbers at once, from a note or an earlier "Copy all". */
@Component({
  selector: 'app-saved-accounts-paste',
  imports: [IonContent, IonIcon, IonButton],
  template: `
    <ion-content>
      <div class="top">
        <span>Paste a list</span>
        <button type="button" class="close" aria-label="Close" (click)="close()">
          <ion-icon name="close" />
        </button>
      </div>
      <p class="hint">One name per line, with its numbers after a colon.</p>
      <textarea
        rows="8"
        aria-label="Account list"
        placeholder="CBE: 1000123456789&#10;Mom: 1000987654321, 0911000000"
        [value]="text()"
        (input)="text.set($any($event.target).value)"
      ></textarea>
      @if (alreadySaved(); as n) {
        <p class="hint">{{ n }} already saved or repeated.</p>
      }
      @if (parsed().skipped.length) {
        <p class="hint">Skipped: {{ parsed().skipped.join(' · ') }}</p>
      }
      <div class="buttons">
        <ion-button fill="clear" size="small" (click)="close()">Cancel</ion-button>
        <ion-button size="small" [disabled]="!fresh().length || saving()" (click)="save()">
          {{ fresh().length ? 'Add ' + fresh().length : 'Add' }}
        </ion-button>
      </div>
    </ion-content>
  `,
  styles: `
    textarea {
      display: block;
      width: 100%;
      margin-top: 12px;
      padding: 10px;
      border: 1px solid var(--viz-baseline);
      border-radius: 8px;
      background: none;
      color: var(--ion-text-color);
      font: inherit;
      font-size: 0.9rem;
      font-variant-numeric: tabular-nums;
      resize: none;
    }
    textarea:focus {
      outline: none;
      border-color: var(--ion-color-primary);
    }
    .hint {
      margin: 8px 0 0;
      font-size: 0.8rem;
      color: var(--viz-muted);
      overflow-wrap: anywhere;
    }
    .buttons {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 12px;
    }
  `,
})
export class SavedAccountsPasteComponent {
  private readonly modal = inject(ModalController);
  private readonly accounts = inject(SavedAccountsService);

  protected readonly text = signal('');
  protected readonly saving = signal(false);
  protected readonly parsed = computed(() => parseList(this.text()));
  protected readonly fresh = computed(() => this.accounts.unsaved(this.parsed().entries));
  protected readonly alreadySaved = computed(
    () => this.parsed().entries.length - this.fresh().length,
  );

  constructor() {
    addIcons({ close });
  }

  protected close(): void {
    void this.modal.dismiss();
  }

  protected async save(): Promise<void> {
    this.saving.set(true);
    try {
      await this.accounts.addMany(this.fresh());
      await this.modal.dismiss();
    } catch (err) {
      console.error('Saving accounts failed', err);
      this.saving.set(false);
    }
  }
}
