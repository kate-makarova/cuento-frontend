import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';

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

  readonly users = this.userService.userList;
  showArchived = signal(false);

  ngOnInit() {
    this.userService.loadUserList();
  }

  toggleArchived() {
    this.showArchived.update(show => !show);
    this.userService.loadUserList(this.showArchived());
  }
}
