import { HttpParams } from '@angular/common/http';
import { Injectable, signal, inject, effect } from '@angular/core';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { UserShort } from '../models/UserShort';
import { UserProfileResponse, UpdateSettingsRequest, User, UpdateSettingsResponse, UserListItem, UserDataUpdate } from '../models/User';
import { Observable, from } from 'rxjs';
import { map, switchMap, tap } from 'rxjs/operators';

@Injectable({ providedIn: 'root' })
export class UserService {
  private apiService = inject(ApiService);
  private authService = inject(AuthService);

  private privateKeySignal = signal<CryptoKey | null>(null);
  readonly privateKey = this.privateKeySignal.asReadonly();

  private privateKeyResolvedSignal = signal(false);
  readonly privateKeyResolved = this.privateKeyResolvedSignal.asReadonly();

  private publicKeyIdSignal = signal<number | null>(null);
  readonly publicKeyId = this.publicKeyIdSignal.asReadonly();

  constructor() {
    effect(() => {
      if (this.authService.isAuthenticated()) {
        if (!this.privateKeySignal()) {
          this.tryRestorePrivateKey();
        }
      } else {
        this.privateKeySignal.set(null);
        this.privateKeyResolvedSignal.set(false);
        this.clearPrivateKeyFromDb().catch(() => {});
      }
    });
  }

  private usersOnPageSignal = signal<UserShort[]>([]);
  readonly usersOnPage = this.usersOnPageSignal.asReadonly();

  readonly userProfileSignal = signal<UserProfileResponse | null>(null);
  readonly userProfile = this.userProfileSignal.asReadonly();

  private userListSignal = signal<UserListItem[]>([]);
  readonly userList = this.userListSignal.asReadonly();

  loadUsersOnPage(pageType: string, pageId: number): void {
    this.apiService.get<UserShort[]>(`users/page/${pageType}/${pageId}`).subscribe({
      next: (data) => {
        this.usersOnPageSignal.set(data);
      },
      error: (err) => {
        console.error('Failed to load users on page', err);
        this.usersOnPageSignal.set([]);
      }
    });
  }

  loadUserProfile(userId: number) {
    return this.apiService.get<UserProfileResponse>(`user/profile/${userId}`);
  }

  /** Edits another user's data; needs edit_others_user_data. */
  updateUserData(userId: number, update: UserDataUpdate) {
    return this.apiService.post<{ message: string }>(`user/update/${userId}`, update);
  }

  /** Loads the user list; archived (including banned) users only when includeArchived is set. */
  loadUserList(includeArchived = false): void {
    const params = includeArchived ? new HttpParams().set('include_archived', 'true') : undefined;
    this.apiService.get<UserListItem[]>('user/list', params).subscribe({
      next: (data) => {
        this.userListSignal.set(data);
      },
      error: (err) => {
        console.error('Failed to load user list', err);
        this.userListSignal.set([]);
      }
    });
  }

  archiveAccount(): Observable<void> {
    return this.apiService.post<void>('user/archive', {});
  }

  searchUsers(term: string): Observable<UserShort[]> {
    return this.apiService.get<UserShort[]>(`user/autocomplete/${encodeURIComponent(term)}`);
  }

  updateUserSettings(settings: UpdateSettingsRequest): Observable<User> {
    return this.apiService.post<UpdateSettingsResponse>('user/settings/update', settings).pipe(
      map(response => response.user)
    );
  }

  loadAndDecryptPrivateKey(hashedPassword: string): Observable<void> {
    return this.apiService.get<{ private_key: string; iv: string; salt: string; public_key_id: number }>('user/private-key').pipe(
      switchMap(data => {
        this.publicKeyIdSignal.set(data.public_key_id ?? null);
        return from(this.decryptPrivateKey(data.private_key, data.iv, data.salt, hashedPassword));
      }),
      switchMap(key => {
        this.privateKeySignal.set(key);
        return from(this.savePrivateKeyToDb(key));
      })
    );
  }

  private async decryptPrivateKey(privateKeyBase64: string, ivBase64: string, saltBase64: string, passphrase: string): Promise<CryptoKey> {
    const encryptedBytes = this.base64ToBuffer(privateKeyBase64);
    const salt = this.base64ToBuffer(saltBase64);
    const iv = this.base64ToBuffer(ivBase64);

    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(passphrase),
      'PBKDF2',
      false,
      ['deriveKey']
    );

    const aesKey = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt']
    );

    const decryptedBuffer = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, encryptedBytes);

    return crypto.subtle.importKey('pkcs8', decryptedBuffer, { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['decrypt']);
  }

  private base64ToBuffer(base64: string): Uint8Array<ArrayBuffer> {
    return Uint8Array.from(atob(base64), c => c.charCodeAt(0));
  }

  generateAndSaveKeys(hashedPassword: string, codes: string[]): Observable<any> {
    return from(this.buildKeysPayload(hashedPassword, codes)).pipe(
      switchMap(payload => this.apiService.post('user/save-keys', payload))
    );
  }

  completePasswordReset(securityCode: string, password: string, hashedPassword: string, codes: string[]): Observable<any> {
    return from(this.buildCompleteResetPayload(securityCode, password, hashedPassword, codes)).pipe(
      switchMap(({ payload, storedKey }) =>
        this.apiService.post<any>('complete-password-reset', payload).pipe(
          switchMap(response => from(this.savePrivateKeyToDb(storedKey)).pipe(
            tap(() => {
              this.privateKeySignal.set(storedKey);
              if (response?.user) {
                this.publicKeyIdSignal.set(null);
              }
            }),
            map(() => response)
          ))
        )
      )
    );
  }

  private async buildCompleteResetPayload(
    securityCode: string,
    password: string,
    hashedPassword: string,
    codes: string[]
  ): Promise<{ payload: any; storedKey: CryptoKey }> {
    const keyPair = await crypto.subtle.generateKey(
      { name: 'RSA-OAEP', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      true,
      ['encrypt', 'decrypt']
    );

    const publicKeyBuffer = await crypto.subtle.exportKey('spki', keyPair.publicKey);
    const hashedCodes = await Promise.all(codes.map(c => this.authService.hashPassword(c)));
    const passwordKey = await this.encryptPrivateKey(keyPair.privateKey, hashedPassword);
    const recoveryKeys = await Promise.all(codes.map(c => this.encryptPrivateKey(keyPair.privateKey, c)));

    const pkcs8Buffer = await crypto.subtle.exportKey('pkcs8', keyPair.privateKey);
    const storedKey = await crypto.subtle.importKey('pkcs8', pkcs8Buffer, { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['decrypt']);

    return {
      payload: {
        security_code: securityCode,
        password,
        codes: hashedCodes,
        private_key: { private_key: passwordKey.private_key, iv: passwordKey.iv, salt: passwordKey.salt },
        recovery_private_keys: recoveryKeys.map(k => ({ private_key: k.private_key, iv: k.iv, salt: k.salt })),
        public_key: { public_key: this.bufferToBase64(publicKeyBuffer) }
      },
      storedKey
    };
  }

  private async buildKeysPayload(hashedPassword: string, codes: string[]): Promise<any> {
    const userId = this.authService.currentUser()!.id;

    const keyPair = await crypto.subtle.generateKey(
      { name: 'RSA-OAEP', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      true,
      ['encrypt', 'decrypt']
    );

    const publicKeyBuffer = await crypto.subtle.exportKey('spki', keyPair.publicKey);
    const hashedCodes = await Promise.all(codes.map(c => this.authService.hashPassword(c)));
    const passwordKey = await this.encryptPrivateKey(keyPair.privateKey, hashedPassword);
    const recoveryKeys = await Promise.all(codes.map(c => this.encryptPrivateKey(keyPair.privateKey, c)));

    return {
      codes: hashedCodes,
      private_key: { user_id: userId, private_key: passwordKey.private_key, iv: passwordKey.iv, salt: passwordKey.salt },
      recovery_private_keys: recoveryKeys.map(k => ({ user_id: userId, private_key: k.private_key, iv: k.iv, salt: k.salt })),
      public_key: { user_id: userId, public_key: this.bufferToBase64(publicKeyBuffer) }
    };
  }

  private async encryptPrivateKey(privateKey: CryptoKey, passphrase: string): Promise<{ private_key: string; iv: string; salt: string }> {
    const privateKeyBuffer = await crypto.subtle.exportKey('pkcs8', privateKey);

    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));

    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(passphrase),
      'PBKDF2',
      false,
      ['deriveKey']
    );

    const aesKey = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt']
    );

    const encryptedBuffer = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, privateKeyBuffer);

    return {
      private_key: this.bufferToBase64(encryptedBuffer),
      iv: this.bufferToBase64(iv),
      salt: this.bufferToBase64(salt)
    };
  }

  hasPrivateKeyInDb(): Promise<boolean> {
    return this.loadPrivateKeyFromDb().then(key => key !== null);
  }

  checkPrivateKeySet(): Observable<boolean> {
    return this.apiService.get<boolean>('user/private-key-check');
  }

  generateRecoveryCodes(count: number = 8): string[] {
    const charset = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    return Array.from({ length: count }, () => {
      const bytes = crypto.getRandomValues(new Uint8Array(16));
      const chars = Array.from(bytes, b => charset[b % charset.length]);
      return `${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}-${chars.slice(12, 16).join('')}`;
    });
  }

  initialSetupAndSaveKeys(hashedPassword: string, codes: string[]): Observable<void> {
    return from(this.buildInitialKeysPayload(hashedPassword, codes)).pipe(
      switchMap(({ payload, storedKey }) =>
        this.apiService.post<void>('user/save-keys', payload).pipe(
          switchMap(() => from(this.savePrivateKeyToDb(storedKey))),
          tap(() => this.privateKeySignal.set(storedKey))
        )
      )
    );
  }

  saveRegeneratedRecoveryCodes(hashedPassword: string, codes: string[]): Observable<void> {
    const userId = this.authService.currentUser()!.id;
    return this.apiService.get<{ private_key: string; iv: string; salt: string }>('user/private-key').pipe(
      switchMap(data => from(this.decryptPrivateKeyToBuffer(data.private_key, data.iv, data.salt, hashedPassword))),
      switchMap(pkcs8Buffer => from(this.encryptBufferWithCodes(pkcs8Buffer, userId, codes))),
      switchMap(({ privateKeys, codes: hashedCodes }) =>
        this.apiService.post<void>('user/save-recovery-keys', { codes: hashedCodes, recovery_private_keys: privateKeys })
      )
    );
  }

  private async buildInitialKeysPayload(
    hashedPassword: string,
    codes: string[]
  ): Promise<{ payload: any; storedKey: CryptoKey }> {
    const userId = this.authService.currentUser()!.id;

    const keyPair = await crypto.subtle.generateKey(
      { name: 'RSA-OAEP', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      true,
      ['encrypt', 'decrypt']
    );

    const publicKeyBuffer = await crypto.subtle.exportKey('spki', keyPair.publicKey);
    const hashedCodes = await Promise.all(codes.map(c => this.authService.hashPassword(c)));
    const passwordKey = await this.encryptPrivateKey(keyPair.privateKey, hashedPassword);
    const recoveryKeys = await Promise.all(codes.map(c => this.encryptPrivateKey(keyPair.privateKey, c)));

    // Re-import as non-extractable for IndexedDB storage
    const pkcs8Buffer = await crypto.subtle.exportKey('pkcs8', keyPair.privateKey);
    const storedKey = await crypto.subtle.importKey('pkcs8', pkcs8Buffer, { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['decrypt']);

    return {
      payload: {
        codes: hashedCodes,
        private_key: { user_id: userId, private_key: passwordKey.private_key, iv: passwordKey.iv, salt: passwordKey.salt },
        recovery_private_keys: recoveryKeys.map(k => ({ user_id: userId, private_key: k.private_key, iv: k.iv, salt: k.salt })),
        public_key: { user_id: userId, public_key: this.bufferToBase64(publicKeyBuffer) }
      },
      storedKey
    };
  }

  private async decryptPrivateKeyToBuffer(
    privateKeyBase64: string,
    ivBase64: string,
    saltBase64: string,
    passphrase: string
  ): Promise<ArrayBuffer> {
    const encryptedBytes = this.base64ToBuffer(privateKeyBase64);
    const salt = this.base64ToBuffer(saltBase64);
    const iv = this.base64ToBuffer(ivBase64);

    const keyMaterial = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
    const aesKey = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt']
    );

    return crypto.subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, encryptedBytes);
  }

  private async encryptBufferWithCodes(
    pkcs8Buffer: ArrayBuffer,
    userId: number,
    codes: string[]
  ): Promise<{ privateKeys: any[]; codes: string[] }> {
    const privateKey = await crypto.subtle.importKey('pkcs8', pkcs8Buffer, { name: 'RSA-OAEP', hash: 'SHA-256' }, true, ['decrypt']);
    const hashedCodes = await Promise.all(codes.map(c => this.authService.hashPassword(c)));
    const recoveryKeys = await Promise.all(codes.map(c => this.encryptPrivateKey(privateKey, c)));
    return {
      codes: hashedCodes,
      privateKeys: recoveryKeys.map(k => ({ user_id: userId, private_key: k.private_key, iv: k.iv, salt: k.salt }))
    };
  }

  private tryRestorePrivateKey(): void {
    this.loadPrivateKeyFromDb()
      .then(key => {
        if (key) {
          this.privateKeySignal.set(key);
        }
        this.privateKeyResolvedSignal.set(true);
      })
      .catch(err => {
        console.error('[UserService] failed to restore private key from IndexedDB', err);
        this.privateKeyResolvedSignal.set(true);
      });
  }

  private openKeyStore(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('cuento_keystore', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('keys');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  private async savePrivateKeyToDb(key: CryptoKey): Promise<void> {
    const db = await this.openKeyStore();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('keys', 'readwrite');
      tx.objectStore('keys').put(key, 'private_key');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  private async loadPrivateKeyFromDb(): Promise<CryptoKey | null> {
    const db = await this.openKeyStore();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('keys', 'readonly');
      const req = tx.objectStore('keys').get('private_key');
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error);
    });
  }

  private async clearPrivateKeyFromDb(): Promise<void> {
    const db = await this.openKeyStore();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('keys', 'readwrite');
      tx.objectStore('keys').delete('private_key');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  private bufferToBase64(buffer: ArrayBuffer | Uint8Array): string {
    return btoa(String.fromCharCode(...new Uint8Array(buffer)));
  }
}
