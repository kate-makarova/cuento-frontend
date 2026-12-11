import { Component, inject, computed, signal, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Router, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { UserService } from '../../services/user.service';
import { AdditionalNavlinkService } from '../../services/additional-navlink.service';
import { AdditionalNavlink, AdditionalNavlinkType } from '../../models/AdditionalNavlink';
import type { OverridableComponent } from '../../runtime-templates/runtime-templates';

export const NAVLINKS_IMPORTS = [RouterLink];

// Rendered by NavlinksSlotDirective into the page's [app-navlinks] element; templates never use this selector.
@Component({
  selector: '[app-navlinks-content]',
  standalone: true,
  imports: NAVLINKS_IMPORTS,
  templateUrl: './navlinks.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  host: { '[class.nav-open]': 'menuOpen()' },
})
export class NavlinksComponent {
  protected authService = inject(AuthService);
  private userService = inject(UserService);
  private additionalNavlinkService = inject(AdditionalNavlinkService);
  private router = inject(Router);

  public isAuthenticated = this.authService.isAuthenticated;
  public currentUser = this.authService.currentUser;
  public hasPrivateKey = this.userService.privateKey;
  public additionalNavlinks = this.additionalNavlinkService.navlinks;
  public canSeeAdminPage = computed(() => this.authService.hasPermission('show_admin_page'));
  public showAiChatNavlink = computed(() => this.authService.hasPermission('show_ai_chat_navlink'));
  public menuOpen = signal(false);

  constructor() {
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => {
      this.menuOpen.set(false);
    });
  }

  toggleMenu(event: Event) {
    event.stopPropagation();
    this.menuOpen.update(v => !v);
  }

  logout(event: Event) {
    event.preventDefault();
    this.authService.logout();
  }

  isLoginNavlinkActive(link: AdditionalNavlink): boolean {
    return link.type === AdditionalNavlinkType.Login && this.isAuthenticated();
  }

  handleNavlink(event: Event, link: AdditionalNavlink) {
    event.preventDefault();
    if (link.type === AdditionalNavlinkType.Login) {
      if (this.isAuthenticated()) return;
      const username = link.config['username'] ?? '';
      const password = link.config['password'] ?? '';
      this.authService.login({ username, password }).subscribe({
        next: () => {
          const url = link.config['url'];
          if (url) {
            this.router.navigateByUrl(url);
          } else if (this.router.url === '/') {
            window.location.reload();
          } else {
            this.router.navigateByUrl('/');
          }
        },
        error: (err) => console.error('Navlink login failed', err)
      });
    } else {
      const url = link.config['url'] ?? '/';
      this.router.navigateByUrl(url);
    }
  }
}

// Lets a forum admin replace this component's template (see runtime-templates.ts).
export const NAVLINKS_OVERRIDABLE: OverridableComponent = { key: 'navlinks', base: NavlinksComponent, imports: NAVLINKS_IMPORTS };
