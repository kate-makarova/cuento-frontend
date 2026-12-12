import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AudioPick, AudioSourcePickerComponent } from './audio-source-picker.component';

describe('AudioSourcePickerComponent', () => {
  let fixture: ComponentFixture<AudioSourcePickerComponent>;
  let picks: AudioPick[];

  async function render(inputs: Record<string, string> = {}) {
    await TestBed.configureTestingModule({ imports: [AudioSourcePickerComponent] }).compileComponents();
    fixture = TestBed.createComponent(AudioSourcePickerComponent);
    for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
    picks = [];
    fixture.componentInstance.picked.subscribe(p => picks.push(p));
    fixture.detectChanges();
    await fixture.whenStable();
  }

  function el(): HTMLElement {
    return fixture.nativeElement;
  }

  function choose(source: string, url: string) {
    const select = el().querySelector<HTMLSelectElement>('select')!;
    select.value = source;
    select.dispatchEvent(new Event('change'));
    const input = el().querySelector<HTMLInputElement>('input')!;
    input.value = url;
    input.dispatchEvent(new Event('input'));
  }

  it('offers a direct file and the services posts can embed', async () => {
    await render();
    const options = Array.from(el().querySelectorAll('option')).map(o => o.value);
    expect(options).toEqual(['', 'soundcloud', 'spotify', 'archive', 'bandcamp']);
    expect(el().querySelector('button')?.textContent?.trim()).toBe('Insert');
  });

  it('emits the chosen source and the trimmed link on click', async () => {
    await render();
    choose('soundcloud', '  https://soundcloud.com/a/b  ');
    el().querySelector<HTMLButtonElement>('button')!.click();
    expect(picks).toEqual([{ sourceSite: 'soundcloud', url: 'https://soundcloud.com/a/b' }]);
  });

  it('emits on Enter in the link field, and an empty link as empty', async () => {
    await render();
    el().querySelector<HTMLInputElement>('input')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(picks).toEqual([{ sourceSite: '', url: '' }]);
  });

  it('starts from the given source, link and label', async () => {
    await render({ initialSource: 'spotify', initialUrl: 'https://open.spotify.com/track/x', actionLabel: 'Save' });
    expect(el().querySelector('button')?.textContent?.trim()).toBe('Save');
    fixture.componentInstance.submit();
    expect(picks[0]).toEqual({ sourceSite: 'spotify', url: 'https://open.spotify.com/track/x' });
  });

  it('reports the source and trimmed link when the user leaves the link field', async () => {
    await render();
    const left: AudioPick[] = [];
    fixture.componentInstance.linkLeft.subscribe(p => left.push(p));
    choose('soundcloud', ' https://soundcloud.com/a/b ');
    el().querySelector<HTMLInputElement>('input')!.dispatchEvent(new Event('blur'));
    expect(left).toEqual([{ sourceSite: 'soundcloud', url: 'https://soundcloud.com/a/b' }]);
    expect(picks).toEqual([]);
  });

  it('emits nothing while disabled', async () => {
    await render();
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();
    const button = el().querySelector<HTMLButtonElement>('button')!;
    expect(button.disabled).toBeTrue();
    el().querySelector<HTMLInputElement>('input')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(picks).toEqual([]);
  });
});
