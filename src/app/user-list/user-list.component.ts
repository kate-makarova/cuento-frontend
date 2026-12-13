import { Component, computed, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';

import { UserService } from '../services/user.service';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-user-list',
  host: { class: 'pun-page' },
  standalone: true,
  imports: [ RouterLink],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './user-list.component.html',
})
export class UserListComponent implements OnInit {
  private userService = inject(UserService);

  private readonly users = this.userService.userList;
  showArchived = signal(false);
  onlyWithCharacters = signal(false);

  readonly visibleUsers = computed(() =>
    this.onlyWithCharacters() ? this.users().filter(user => user.characters.length > 0) : this.users()
  );

  ngOnInit() {
    this.userService.loadUserList();
  }

  toggleArchived() {
    this.showArchived.update(show => !show);
    this.userService.loadUserList(this.showArchived());
  }

  toggleOnlyWithCharacters() {
    this.onlyWithCharacters.update(only => !only);
  }
}
