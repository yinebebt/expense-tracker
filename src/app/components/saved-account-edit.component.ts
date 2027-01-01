import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { AlertController, IonButton, IonContent, IonIcon, ModalController } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { close } from 'ionicons/icons';
import { cleanEntry, SavedAccount } from '../models/saved-account';
import { SavedAccountsService } from '../services/saved-accounts.service';

/** Adds or edits an account number kept for copying. Opened by TxDetailService. */
@Component({
  selector: 'app-saved-account-edit',
  imports: [IonContent, IonIcon, IonButton],
  template: `
    <ion-content>
      <div class="top">
        <span>{{ saved ? 'Edit account' : 'Save an account' }}</span>
        <button type="button" class="close" aria-label="Close" (click)="close()">
          <ion-icon name="close" />
        </button>
      </div>

      <label>
        <span>Name</span>
        <input
          placeholder="CBE, Mom…"
          autocapitalize="words"
          [value]="label()"
          (input)="label.set($any($event.target).value)"
        />
      </label>
      <label>
        <span>Number</span>
        <input
          class="number"
          inputmode="tel"
          autocomplete="off"
          placeholder="Account or phone number"
          [value]="number()"
          (input)="number.set($any($event.target).value)"
        />
      </label>
      <p class="hint">Stays on this phone, not encrypted. Don’t save PINs or passwords.</p>

      <div class="buttons">
        @if (saved) {
          <ion-button
            class="delete"
            fill="clear"
            size="small"
            color="danger"
            (click)="confirmDelete()"
            >Delete</ion-button
          >
        }
        <ion-button fill="clear" size="small" (click)="close()">Cancel</ion-button>
        <ion-button size="small" [disabled]="!entry() || saving()" (click)="save()"
          >Save</ion-button
        >
      </div>
    </ion-content>
  `,
  styles: `
    label {
      display: block;
      margin-top: 14px;
    }
    label span {
      font-size: 0.8rem;
      color: var(--viz-muted);
    }
    input {
      width: 100%;
      border: 0;
      border-bottom: 1px solid var(--viz-baseline);
      padding: 6px 0;
      background: none;
      color: var(--ion-text-color);
      font: inherit;
    }
    input:focus {
      outline: none;
      border-bottom-color: var(--ion-color-primary);
    }
    .number {
      font-size: 1.2rem;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }
    .number::placeholder {
      font-size: 1rem;
      font-weight: 400;
    }
    .hint {
      margin: 12px 0 0;
      font-size: 0.8rem;
      color: var(--viz-muted);
    }
    .buttons {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 12px;
    }
    .delete {
      margin-inline-end: auto;
    }
  `,
})
export class SavedAccountEditComponent implements OnInit {
  /** Set through the modal's componentProps; null adds a new one. */
  saved: SavedAccount | null = null;

  private readonly modal = inject(ModalController);
  private readonly alerts = inject(AlertController);
  private readonly accounts = inject(SavedAccountsService);

  protected readonly label = signal('');
  protected readonly number = signal('');
  protected readonly saving = signal(false);
  protected readonly entry = computed(() => cleanEntry(this.label(), this.number()));

  constructor() {
    addIcons({ close });
  }

  ngOnInit(): void {
    if (!this.saved) return;
    this.label.set(this.saved.label);
    this.number.set(this.saved.number);
  }

  protected close(): void {
    void this.modal.dismiss();
  }

  protected async save(): Promise<void> {
    const entry = this.entry();
    if (!entry) return;
    this.saving.set(true);
    try {
      await this.accounts.save(entry, this.saved?.id);
      await this.modal.dismiss();
    } catch (err) {
      console.error('Saving account failed', err);
      this.saving.set(false);
    }
  }

  protected async confirmDelete(): Promise<void> {
    const saved = this.saved;
    if (!saved) return;
    const alert = await this.alerts.create({
      header: 'Delete this number?',
      message: `${saved.label}: ${saved.number}`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Delete',
          role: 'destructive',
          handler: () => {
            void this.modal.dismiss();
            this.accounts
              .delete(saved.id)
              .catch((err) => console.error('Deleting account failed', err));
          },
        },
      ],
    });
    await alert.present();
  }
}
