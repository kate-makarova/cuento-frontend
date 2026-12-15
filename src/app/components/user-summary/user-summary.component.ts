import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FeatureService } from '../../services/feature.service';
import { CurrencyService } from '../../services/currency.service';
import { UserProfileResponse } from '../../models/User';

/**
 * A user's summary: avatar, registration, post counts, balance and profile links. Used on the profile page and
 * the user dashboard; the host element is the page's `.main-item.user-minimal-info` block.
 */
@Component({
  selector: '[app-user-summary]',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './user-summary.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserSummaryComponent {
  private featureService = inject(FeatureService);
  private currencyService = inject(CurrencyService);

  profile = input.required<UserProfileResponse>();
  isOwn = input(false);
  editUser = output<void>();

  isArchived = computed(() => this.profile().user_status === 1);
  canEditUserData = computed(() => !!this.profile().can_edit_user_data);
  showBalance = computed(() => this.featureService.isFeatureActive('currency') && this.profile().currency_amount != null);
  currencyName = computed(() => this.currencyService.settings().currency_name);
}
