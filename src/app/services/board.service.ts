import { Injectable, signal, inject } from '@angular/core';
import { ApiService } from './api.service';
import { Board } from '../models/Board';

@Injectable({ providedIn: 'root' })
export class BoardService {
  private apiService = inject(ApiService);

  private boardSignal = signal<Board>({
    site_name: "",
    domain: "",
    total_user_number: 0,
    total_character_number: 0,
    total_topic_number: 0,
    total_post_number: 0,
    total_episode_number: 0,
    total_episode_post_number: 0,
    last_registered_user: null,
    posts_per_page: 15,
    visual_navlinks_after_header_panel: 'n',
    auto_archiving_show_page_link: 'n',
    auto_archiving_enabled: 'n',
    auto_archiving_days: '',
    use_image_uploading: 'y',
    allow_custom_user_smiles: 'n',
    resize_custom_user_smiles: 'n',
    use_image_proxy: 'n',
    user_avatar_width: undefined,
    user_avatar_height: undefined,
    user_avatar_less: 'n',
    character_avatar_width: undefined,
    character_avatar_height: undefined
  });
  readonly board = this.boardSignal.asReadonly();

  loadBoard(): void {
    this.apiService.get<Board>('board/info').subscribe({
      next: (data) => {
        this.boardSignal.set(data);
      },
      error: (err) => {
        console.error('Failed to load board info', err);
      }
    });
  }
}
