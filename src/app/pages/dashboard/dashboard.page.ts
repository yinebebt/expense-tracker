import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonNote,
  IonList,
  IonListHeader,
  IonProgressBar,
  IonRefresher,
  IonRefresherContent,
  IonRouterLink,
  IonSegment,
  IonSegmentButton,
  IonSegmentContent,
  IonSegmentView,
  IonTitle,
  IonToolbar,
  RefresherCustomEvent,
  ToastController,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  alertCircleOutline,
  chevronBackOutline,
  chevronForwardOutline,
  copyOutline,
  eyeOffOutline,
  eyeOutline,
  settingsOutline,
  swapHorizontalOutline,
} from 'ionicons/icons';
import { CategoryBarComponent } from '../../components/category-bar.component';
import { TxItemComponent } from '../../components/tx-item.component';
import { WeekChartComponent } from '../../components/week-chart.component';
import { copyText } from '../../models/clipboard';
import { DAY, localDateValue } from '../../models/dates';
import { formatMinor, MASK } from '../../models/money';
import { formatList, SavedAccount } from '../../models/saved-account';
import { Category, CATEGORY_LABELS } from '../../models/transaction.model';
import { SavedAccountsService } from '../../services/saved-accounts.service';
import { TxDetailService } from '../../services/tx-detail.service';
import { SmsSyncService } from '../../services/sms-sync.service';
import { TransactionService } from '../../services/transaction.service';
import {
  countedIn,
  dayRange,
  monthSummary,
  total,
  weekRange,
  weekSummary,
} from '../../summary/summary';

const HIDE_AMOUNT_KEY = 'dashboard.hideAmount';

type View = 'week' | 'accounts' | 'summary';

function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

@Component({
  selector: 'app-dashboard',
  imports: [
    DatePipe,
    NgTemplateOutlet,
    RouterLink,
    IonRouterLink,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonIcon,
    IonContent,
    IonList,
    IonItem,
    IonLabel,
    IonNote,
    IonProgressBar,
    IonRefresher,
    IonRefresherContent,
    IonSegment,
    IonSegmentButton,
    IonSegmentView,
    IonSegmentContent,
    TxItemComponent,
    WeekChartComponent,
    CategoryBarComponent,
  ],
  templateUrl: './dashboard.page.html',
  styleUrl: './dashboard.page.scss',
})
export class DashboardPage {
  private readonly txService = inject(TransactionService);
  private readonly router = inject(Router);
  protected readonly sync = inject(SmsSyncService);
  protected readonly txDetail = inject(TxDetailService);
  protected readonly saved = inject(SavedAccountsService);
  private readonly toasts = inject(ToastController);

  protected readonly today = this.txService.today.asReadonly();
  protected readonly hasData = computed(() => this.txService.transactions().length > 0);
  protected readonly reviewCount = computed(
    () => this.txService.transactions().filter((t) => t.needsReview).length,
  );
  protected readonly balances = this.txService.balances;
  protected readonly balanceTotal = computed(() =>
    this.balances().reduce((sum, b) => sum + b.balanceMinor, 0),
  );
  /** The day picked in the week chart, at local midnight; null means today. The chart shows its week. */
  protected readonly picked = signal<Date | null>(null);
  protected readonly pickedDay = computed(() => this.picked() ?? this.today().start);
  protected readonly week = computed(() =>
    weekSummary(this.txService.transactions(), this.pickedDay()),
  );
  protected readonly pickedIndex = computed(() =>
    this.week().days.findIndex((d) => d.day.getTime() === this.pickedDay().getTime()),
  );
  protected readonly pickedTotal = computed(() => this.week().days[this.pickedIndex()].spentMinor);
  protected readonly pickedReceived = computed(() =>
    total(this.txService.transactions(), 'credit', dayRange(this.pickedDay())),
  );
  /** Whether the list shows the day's income instead of its spending. Kept when the day changes. */
  protected readonly showingIncome = signal(false);
  protected readonly listed = computed(() =>
    countedIn(
      this.txService.transactions(),
      this.showingIncome() ? 'credit' : 'debit',
      dayRange(this.pickedDay()),
    ),
  );
  /** Days from the picked day to today; negative for later days this week. */
  private readonly daysAgo = computed(() =>
    Math.round((this.today().start.getTime() - this.pickedDay().getTime()) / DAY),
  );
  /** "Today" or "Yesterday"; other days show their name. */
  protected readonly dayTitle = computed(() =>
    this.daysAgo() === 0 ? 'Today' : this.daysAgo() === 1 ? 'Yesterday' : null,
  );
  protected readonly upcoming = computed(() => this.daysAgo() < 0);

  protected readonly isThisWeek = computed(
    () => this.week().end.getTime() > this.today().start.getTime(),
  );
  /** "This week" or "Last week"; older weeks show their dates. */
  protected readonly weekTitle = computed(() => {
    const thisMonday = weekRange(this.today().start).start.getTime();
    const weeksAgo = Math.round((thisMonday - this.week().start.getTime()) / (7 * DAY));
    return weeksAgo === 0 ? 'This week' : weeksAgo === 1 ? 'Last week' : null;
  });
  /** Going back stops at the week of the oldest transaction. */
  protected readonly hasEarlier = computed(() =>
    this.txService.transactions().some((t) => t.occurredAt < this.week().start.getTime()),
  );

  /** Months back from the current one on the Summary page; 0 is this month. */
  protected readonly monthsBack = signal(0);
  protected readonly month = computed(() => {
    const t = this.today().start;
    return monthSummary(
      this.txService.transactions(),
      new Date(t.getFullYear(), t.getMonth() - this.monthsBack(), 1),
    );
  });
  /** "December", with the year when it isn't this one. */
  protected readonly monthFormat = computed(() =>
    this.month().start.getFullYear() === this.today().start.getFullYear() ? 'MMMM' : 'MMMM y',
  );
  /** Going back stops at the month of the oldest transaction. */
  protected readonly hasEarlierMonth = computed(() =>
    this.txService.transactions().some((t) => t.occurredAt < this.month().start.getTime()),
  );

  /** The page shown; swiping or tapping the segment changes it. */
  protected readonly view = signal<View>('week');
  /** Pages scrolled away from the top, where pull-to-refresh has to stay off. */
  protected readonly scrolledDown = signal<Partial<Record<View, boolean>>>({});

  protected readonly MASK = MASK;
  protected readonly fmt = formatMinor;
  /** Masks the amounts on all three pages, e.g. when someone else can see the screen. Remembered on this phone. */
  protected readonly amountHidden = signal(readFlag(HIDE_AMOUNT_KEY));
  protected readonly money = (minor: number) =>
    this.amountHidden() ? `ETB ${MASK}` : formatMinor(minor);

  /** The eye toggle leaves only the last four digits; copying still takes the whole number. */
  protected readonly savedNumber = (number: string) =>
    this.amountHidden() ? `•••• ${number.slice(-4)}` : number;

  constructor() {
    addIcons({
      settingsOutline,
      alertCircleOutline,
      swapHorizontalOutline,
      eyeOutline,
      eyeOffOutline,
      chevronBackOutline,
      chevronForwardOutline,
      copyOutline,
    });
  }

  protected pickDay(i: number | null): void {
    this.picked.set(i === null ? null : this.week().days[i].day);
  }

  /** Same weekday a week back or ahead; a day past today becomes today. */
  protected shiftWeek(weeks: number): void {
    const d = this.pickedDay();
    const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7 * weeks);
    this.picked.set(next.getTime() >= this.today().start.getTime() ? null : next);
  }

  protected showCategory(c: Category): void {
    void this.router.navigate(['/tabs/transactions'], {
      queryParams: {
        q: CATEGORY_LABELS[c],
        from: localDateValue(this.month().start.getTime()),
        to: localDateValue(this.month().end.getTime() - 1),
      },
    });
  }

  protected copySaved(a: SavedAccount): Promise<void> {
    return this.copy(a.number, `${a.label} number copied`);
  }

  protected copyAllSaved(): Promise<void> {
    return this.copy(formatList(this.saved.accounts()), 'All saved accounts copied');
  }

  private async copy(text: string, done: string): Promise<void> {
    const message = (await copyText(text)) ? done : 'Copy failed';
    const toast = await this.toasts.create({ message, duration: 1500 });
    await toast.present();
  }

  protected onPanelScroll(view: View, event: Event): void {
    const down = (event.target as HTMLElement).scrollTop > 0;
    if (this.scrolledDown()[view] !== down)
      this.scrolledDown.update((m) => ({ ...m, [view]: down }));
  }

  protected toggleAmount(): void {
    const hidden = !this.amountHidden();
    this.amountHidden.set(hidden);
    try {
      localStorage.setItem(HIDE_AMOUNT_KEY, hidden ? '1' : '0');
    } catch {
      // Storage unavailable: the choice lasts until the app restarts.
    }
  }

  protected async refresh(event: RefresherCustomEvent): Promise<void> {
    await this.sync.sync();
    await this.txService.load(); // also rolls "today" over after midnight
    await event.target.complete();
  }
}
