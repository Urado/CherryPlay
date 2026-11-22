/** @jest-environment node */
import { Library } from '../../Domains/Library/library';
import { InMemoryLibraryRepository } from '../../Domains/Library/repository';

test('stores a track time signature independently from BPM and restores it', async () => {
  const repository = new InMemoryLibraryRepository();
  const library = await Library.open(repository, 'catalog');
  library.addTrack({ id: 'track', fileRef: '/audio.mp3' });
  library.setBpm('track', 120);
  const setTimeSignature: unknown = Reflect.get(library, 'setTimeSignature');
  expect(typeof setTimeSignature).toBe('function');
  if (typeof setTimeSignature !== 'function') throw new Error('Missing time signature operation');
  Reflect.apply(setTimeSignature, library, ['track', '3/4']);
  await library.save();
  const reopened = await Library.open(repository, 'catalog');
  expect(reopened.snapshot().tracks[0]).toMatchObject({ bpm: 120, timeSignature: '3/4' });
});
