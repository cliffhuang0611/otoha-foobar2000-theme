# Changelog

## 1.5.0

- Search inside Play order: click the search icon beside its heading, or press **Ctrl+F** with the queue focused. The list narrows to matching titles, artists, and albums. Play next and double-click clear the search text for the next one. Enter finishes typing; Escape or the X shows the full order again at the current track.
- Add **Play next** to track menus. It moves the track to directly after the current one instead of adding a copy; a track that is not in Play order yet is added. The latest pick plays first, and saved playlists are unchanged.

## 1.4.1

- Open foobar2000's DSP Manager directly: right-click the audio icon beside volume, or choose **DSP preset → Edit DSPs...**.

## 1.4.0

- Show Chinese and Japanese IME text inside Search, the Ctrl+F filter, and Rename while it is being composed, underlined until confirmed, with the candidate list beside the field. Requires JSplitter 3.9.8 or later; older versions behave as before.
- Leave the field and its selection unchanged when a composition is cancelled, and keep unconfirmed text when Save is clicked in Rename.
- Treat rare kanji, emoji, and combined characters as one character for the caret, Backspace, Delete, and mouse clicks.
- Stop typing in fullscreen from changing a hidden Search.
- Bundle JSplitter 3.9.17. The installer updates a JSplitter older than 3.9.8.

## 1.3.1

- Fix Play order showing and playing the wrong playlist after another playlist is deleted, moved, or inserted, in Otoha or elsewhere. Page history follows too.
- Fix the lyrics editor reopening an older preview instead of the lyrics just saved, or a different source than the panel shows.
- Fix a script error when Play order changes while no playlist is active, for example after deleting the open one.
- Treat tracks inside one file (CUE sheets, chapters) as separate tracks in shuffle, removal, Play order titles, artwork, and highlighting.
- Keep applied lyric previews over local lyrics after changing tracks.
- Correct the direction of the LRC `[offset]` tag: positive values now show lyrics sooner.
- Let Escape leave fullscreen and close the duplicate and Normalize prompts and the sort and group menus.
- Merge artist and album names that differ only in capitalization.
- Keep the track selection in the open playlist when Play order changes.
- Show the full "Artists in your library" heading, end long artist names with an ellipsis instead of clipping both sides, and fix the scroll arrows in long playlist menus.
- Avoid re-reading the whole Play order on every track change.
- Add an automated test suite, and correct the visualizer count and Queue width notes in the README.

## 1.3.0

- Add resizable Queue/Lyrics panels with separate saved widths for compact and large windows.
- Add a main lyrics view with a microphone toggle, navigation history, and restoration of the previous page and scroll position.
- Keep Queue visible alongside main lyrics and indicate when sidebar lyrics are open in the main view.
- Reuse the complete playback bar in fullscreen, including Stop, output settings, and consistent control sizes.

## 1.2.0

- Add drag-and-drop reordering of sidebar playlists, with an insertion marker, drag preview, and edge scrolling.
- Save the native playlist order and use the same order for Home playlist cards, keeping All Songs pinned.
- Keep playback references and navigation history aligned when playlist indexes change.

## 1.1.0

- Add drag-and-drop reordering of playlist tracks in Sort: Default.
- Move multiple selected tracks together, with an insertion marker and edge scrolling.
- Preserve duplicate entries and use native playlist moves without restarting playback.
- Disable internal reordering for sorted, filtered, and read-only playlists.
- Document saving the updated stored playlist order to M3U8 through Save playlist.

## 1.0.0

First Otoha release, based on Verdant by superziper.

- Introduce Otoha branding, a centralized Frosted Cyan palette, and updated screenshots.
- Expand library browsing, playlist editing, navigation history, and responsive layouts.
- Add persistent, editable Play order with multi-track selection and drag-and-drop.
- Add manual LRCLIB lookup, lyric editing, timestamps, and file/metadata saving.
- Remove the UI Wizard dependency and improve panel repainting in light mode.
- Document independent installation, removal, and reinstallation using Columns UI layouts.
- Make installer backups optional, with bounded retention; exclude core/component configuration snapshots from releases.
