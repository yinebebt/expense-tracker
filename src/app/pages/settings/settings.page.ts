import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { App } from '@capacitor/app';
import {
  AlertController,
  IonBackButton,
  IonButtons,
  IonButton,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonNote,
  IonProgressBar,
  IonTitle,
  IonToolbar,
  ToastController,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { downloadOutline, refresh, trashOutline } from 'ionicons/icons';
import { localDateValue } from '../../models/dates';
import { SOURCES } from '../../parsing/rules';
import { ExportService } from '../../services/export.service';
import { IMPORT_WINDOW_DAYS, SmsSyncService } from '../../services/sms-sync.service';
import { TransactionService } from '../../services/transaction.service';

const ACCESS_TEXT = {
  granted: ['Allowed', 'success'],
  prompt: ['Not allowed yet', 'warning'],
  denied: ['Blocked', 'danger'],
  unavailable: ['Android only', 'medium'],
} as const;

@Component({
  selector: 'app-settings',
  imports: [
    DatePipe,
    RouterLink,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonBackButton,
    IonContent,
    IonList,
    IonListHeader,
    IonItem,
    IonLabel,
    IonNote,
    IonProgressBar,
    IonButton,
    IonIcon,
  ],
  templateUrl: './settings.page.html',
  styleUrl: './settings.page.scss',
})
export class SettingsPage {
  private readonly txService = inject(TransactionService);
  private readonly alerts = inject(AlertController);
  private readonly toasts = inject(ToastController);
  private readonly exporter = inject(ExportService);
  protected readonly sync = inject(SmsSyncService);

  protected readonly windowDays = IMPORT_WINDOW_DAYS;
  protected readonly supported = SOURCES.map((s) => s.source);
  protected readonly showSupported = signal(false);
  protected readonly count = computed(() => this.txService.transactions().length);
  protected readonly busy = signal(false);
  protected readonly version = signal('');

  protected readonly accessText = computed(() => {
    const a = this.sync.access();
    return a ? ACCESS_TEXT[a] : null;
  });

  /** Value for the "import from" date input; empty means the default window. */
  protected readonly importStartInput = computed(() => {
    const v = this.sync.importStart();
    return v === null ? '' : localDateValue(v);
  });

  protected readonly reimportLabel = computed(() => {
    const v = this.sync.importStart();
    return v === null ? `Re-read ${this.windowDays} days` : `Re-read from ${localDateValue(v)}`;
  });

  constructor() {
    addIcons({ refresh, downloadOutline, trashOutline });
    App.getInfo()
      .then((info) => this.version.set(`${info.version} (${info.build})`))
      .catch(() => this.version.set('browser build'));
  }

  protected async exportCsv(): Promise<void> {
    this.busy.set(true);
    let message: string;
    try {
      const res = await this.exporter.exportCsv();
      message = 'savedAs' in res ? `Saved to ${res.savedAs}` : 'Exported';
    } catch (err) {
      console.error('Export failed', err);
      message = 'Export failed';
    } finally {
      this.busy.set(false);
    }
    const toast = await this.toasts.create({ message, duration: 3000 });
    await toast.present();
  }

  /** `value` is a date-input string ("2026-10-24"), or empty to go back to the default window. */
  protected setImportStart(value: string): void {
    void this.sync.setImportStart(value ? new Date(`${value}T00:00`).getTime() : null);
  }

  protected async confirmClear(): Promise<void> {
    const since = this.sync.importStart();
    const window = since === null ? `last ${IMPORT_WINDOW_DAYS} days` : `from ${localDateValue(since)}`;
    const alert = await this.alerts.create({
      header: 'Delete all transactions?',
      message: `Hand-added ones are gone for good. SMS ones return on the next check (${window}); categories, balances and saved accounts stay.`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: 'Delete', role: 'destructive', handler: () => this.clear() },
      ],
    });
    await alert.present();
  }

  private async clear(): Promise<void> {
    this.busy.set(true);
    try {
      await this.txService.clear();
    } finally {
      this.busy.set(false);
    }
  }
}
