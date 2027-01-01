import { computed, inject, Injectable, signal } from '@angular/core';
import { groupByLabel, SavedAccount, SavedAccountInput } from '../models/saved-account';
import { DatabaseService } from './database.service';

@Injectable({ providedIn: 'root' })
export class SavedAccountsService {
  private readonly db = inject(DatabaseService);
  private readonly all = signal<SavedAccount[]>([]);

  /** In the order they were added. */
  readonly accounts = this.all.asReadonly();
  readonly groups = computed(() => groupByLabel(this.all()));

  async load(): Promise<void> {
    this.all.set(await this.db.savedAccounts());
  }

  async save(entry: SavedAccountInput, id: string = crypto.randomUUID()): Promise<void> {
    await this.db.saveAccounts([{ ...entry, id }]);
    await this.load();
  }

  /** Entries whose number isn't saved yet, each number once. */
  unsaved(entries: SavedAccountInput[]): SavedAccountInput[] {
    const seen = new Set(this.all().map((a) => a.number));
    return entries.filter((e) => !seen.has(e.number) && seen.add(e.number));
  }

  async addMany(entries: SavedAccountInput[]): Promise<void> {
    await this.db.saveAccounts(
      this.unsaved(entries).map((e) => ({ ...e, id: crypto.randomUUID() })),
    );
    await this.load();
  }

  async delete(id: string): Promise<void> {
    await this.db.deleteSavedAccount(id);
    await this.load();
  }
}
