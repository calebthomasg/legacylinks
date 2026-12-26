# Dinglehopper · Home and Settings v0.1.16

Source for the Waveshare ESP32-S3-Touch-LCD-2.8C, carried forward from the Petopia source candidate based on the v0.1.12 dial. The Pets entry reads four independently selectable layers on a 240 × 240 canvas. Coat-specific patterns follow the coat. The original embedded cat provides the fallback. Save cat commits all four traits together to internal flash. A restart restores the last explicitly saved combination. The SD card still supplies the artwork.

## Home and Settings

Home uses eight fixed touch targets based on the supplied vectors. Settings rows open directly and fade with distance from the center as the list scrolls. Back preserves the list position. The interface uses Nunito and a repeating four-pixel-high dithered strip of the supplied gradient for the round RGB565 display.

The device picks one of 20 greetings at boot and avoids repeating the previous greeting. Time syncs over Wi-Fi and uses US Central time with daylight saving. After sync the firmware writes UTC to the onboard clock for offline startup while the clock retains power. An invalid clock displays a waiting state. Battery bars are approximate voltage bands using the vendor divider calibration. The Battery page shows measured voltage. Brightness persists on slider release, and Storage reports used and free space on the mounted FAT volume.

Confirm direct taps, scroll smoothness, row selection throughout the fade, brightness after restart, storage readings, and offline clock retention on hardware. Account, Friends, and Trailhead are entry-point previews. Clock currently displays local time.

## Card layout

Run `python3 tools/pack_petopia.py OUTPUT/trailhead/petopia` (Pillow required) or use the prepared card folder. Copy just the petopia subfolder into the existing trailhead directory. Petopia opens the files for reading. The intro, manifest, and opening image are independent of this screen.

The v0.1.0 sketch and Waveshare 2.8C Arduino SD example use one-bit SD_MMC with CLK 2, CMD 1, D0 42 and EXIO4 high. The display finishes its command sequence and releases LCD chip select before Petopia requests those pins. Screen refresh uses the separate RGB interface. Mounting is deferred until Pets opens and automatic formatting is disabled. A failed read returns to the built-in cat. Retry card remounts after a read failure. Only the current cropped layers occupy external RAM. Each layer starts with PET1, followed by four little-endian 16-bit fields (x, y, width, height), then three bytes per pixel (RGB565 little-endian, alpha).

## Rebuild and test

Use Arduino CLI, Arduino-ESP32 3.0.2, LVGL 8.3.10, Python with esptool 4.6 dependencies, and the matching Espressif SDK. Verify the SDK archive SHA-256 before extracting it.

- SDK archive: https://dl.espressif.com/AE/esp-dev-kits/esp32-3.0.2-h.tar.xz
- SDK SHA-256: d6c90bb22ff219e4bf56c802f6c0eb7a2880ec7a342054c8d1283f2a53f97b13
- LVGL commit: 06e229cc7679c01119ca5d905a1f9dad96f475f0
- Export LVGL_PATH to the LVGL checkout and PETOPIA_SDK to the extracted directory containing esp32s3/. Run `sh tools/build.sh`. Use only rebuilt/TrailheadFirstBoot.ino.bin for application updates.
- From this directory run each of tests/run-network-tests.py, tests/run-ota-tests.py, tests/run-cloud-tests.py, and tests/run-dial-tests.py with Python 3. The last uses LVGL_PATH and Pillow. Cloud tests use system OpenSSL and cJSON.
- The web repository's release catalog and byte integrity tests run with `node --test scripts/test-firmware.mjs` from repository root.

## Hardware acceptance

v0.1.14 coat cycling passed on the user’s Dinglehopper. This observation covers the coat fix.

v0.1.15 save and restore passed on the Dinglehopper. The owner saved a custom combination, powered the device off, and confirmed the same cat returned after powering it on.

Pending card-removal check: with power off, remove the card, boot once, then power down to reinstall it. Confirm the saved cat returns.

Use Settings → Firmware updates to install test-channel builds. On wall power, confirm a clean boot and saved Wi-Fi reconnect. Open Pets, change each feature, mix coat and pattern, and return via Back to dial. Repeat after a restart. Test the embedded fallback by powering down, removing the card, and rebooting. Power down before reinserting the card. Check the screen for drift and touch offset, and verify Settings, Wi-Fi, local upload, and Check for updates. Check GPS separately in the workflow actually used with the prototype. The supplied sketch has no GNSS receiver driver. Record observations before promoting this image.

The fallback USB recovery procedure may be needed if the application cannot boot. The repository's existing OTA implementation does not automatically roll back a valid but nonbooting image.

### Petopia navigation and feeding · 0.1.42

Use the artist's shop chevrons from tools/intro.cjs throughout Petopia, including home, close-ups, menus and the doorway. Preserve the right angle, orientation and proportions. Use a contrasting foreground on the illustration and an invisible touch target. Never add circular backplates or substitute text glyphs. Preserve the supplied speech bubbles and tap-by-tap progression.

Tap the shelf bag to preview the matching snack. Cancel leaves inventory alone. Confirmation must save before pouring, chewing and showing the charged aura. Replay stays isolated. With one starter meal, adopted pets without that meal count as charged, including existing saves. Before adding repeatable food or spending an ability, migrate to an independent persisted charge state.

### Firmware Updates · 0.1.42

Backup DNS is opt-in and saved. If the network cannot resolve the update host, enable Backup DNS on the idle Firmware Updates screen and check again. This temporarily tries Cloudflare 1.1.1.1 for the lookup and restores the network resolver. HTTPS verification and checksum validation remain mandatory. It requires working Wi-Fi and a network that permits that DNS traffic. Older builds may need Local upload or another network once.

### GPS reception diagnostic · 0.1.43 (test candidate)

Target is the round Waveshare ESP32-S3-Touch-LCD-2.8C, not the separate 4.3-inch firmware.
Settings → GPS Diagnostic. Original position parsing remains in place for Trailhead and Compass. The independent monitor validates NMEA checksums and distinguishes **unknown/stale** GSV data from a completed report of zero satellites. It tracks complete GSV sequences by talker (uses a combined GN report instead of adding it to constellation reports), sorts up to ten strongest positive reported C/N0 values, reads GGA satellites used/fix quality, GSA fix mode, RMC validity, and counts I2C address-probe failures, valid/invalid checksums and parser errors. Counts reflect reported receiver data; they are not direct RF measurements. Original display of position is preserved in Compass, and raw GGA/RMC are accessible from Details. Details → Next cycles receiver stats and latest valid GGA/RMC/GSA/GSV/PMTK response. Raw messages may contain coordinates; they remain local.

On diagnostic entry only, send PMTK314 to request GGA/RMC/GSA every fix and GSV every five fixes, PMTK220 for 1 Hz, then PMTK414 to query the active output configuration. Check ACK results and confirm messages actually arrive; no receiver reset, forced cold start, or flash write. A missing response does not mean the command succeeded. The firmware sends commands again only on reentry or reconnect.

Isolate radios temporarily turns off Wi-Fi without saving a new preference or deleting network credentials. Bluetooth is not started by this firmware; it checks controller status and refuses to claim isolation if Bluetooth is unexpectedly active. Blocks isolation while a firmware/artwork/map download or reboot is active. Automatically releases the temporary override on leaving the GPS screen; normal Wi-Fi reconnection follows the saved setting. The radio elapsed timer restarts when toggled; the receiver is not power-cycled. Automatic background update checks are suppressed during GPS testing.

Field acceptance:
1. Install the app-only test image using the established 2.8C update path. Go outdoors with antenna upward, clear sky view, on battery with USB disconnected. Leave GPS antenna at least several inches from the display and antenna path clear.
2. Enter diagnostic. Wait for the GSV report; if unavailable, inspect raw data and PMTK acknowledgments rather than concluding zero satellites.
3. Observe 5–10 minutes with Wi-Fi on (ensure it is actually on in Settings). Record in-view/in-use, signal bars, elapsed time, LED PPS, and receiver details. Do not move hardware.
4. Tap Isolate radios; verify the screen reads Wi-Fi off and BT off. Record after an equal period. Restore Wi-Fi and repeat to control for satellites becoming available naturally. Compare repeated patterns rather than a single change. If either test obtains a first fix, cold-start acquisition times across windows are not directly comparable.
5. If no fix and usable GSV, compare C/N0 and counts. If GSV is absent despite ACKs or all satellites remain undetected, proceed to independent receiver tests on clean power. If raw GGA/RMC show a fix but screen/map disagrees, investigate the position parser.
6. Exit diagnostics and verify Wi-Fi reconnects if previously enabled. Reopen Trailhead and Compass; check real position, live map updates and heading. Confirm update screen and Petopia still work.

Host parser regression: `c++ -std=c++11 -Wall -Wextra -Werror tests/test-gps-reception.cpp -o /tmp/gps-reception && /tmp/gps-reception`. Hardware acceptance is pending.

### Display standby · 0.1.45 test candidate

For the round Waveshare ESP32-S3-Touch-LCD-2.8C only. With the physical slide switch ON, tap BOOT to turn the backlight off; tap again to restore the saved brightness and active page. No reboot, no changes to the saved brightness, and no suspension of clock, Wi-Fi, GPS, NFC, compass, downloads or game services. Touch is suppressed while dark and through a wake guard; a touch held across wake is discarded until release. An alarm or completed timer wakes the display. RESET remains hardware reset; the slide switch remains actual battery-power control. Do not hold BOOT while powering on or resetting: GPIO0 is a boot-strapping pin.

Acceptance on the physical prototype: verify a short tap, repeated taps, long hold, wake at brightness 10%, wake at brightness 100%, touch while dark/held across wake, Stopwatch and Timer continuing, alarm waking and sounding, GPS fix and Wi-Fi continuity, and reboot with BOOT released. Confirm the mechanical plunger springs back freely and never preloads the underlying switch. Measure actual standby battery consumption separately; this is not deep sleep.

### Wardrobe · 0.1.46
Tap a cat in the room, then a category on the right. The chevrons cycle through ten items and the empty slot. Switch categories to combine pieces. Cancel discards the whole draft. Save writes four IDs to one versioned key per pet in device preferences. Replay uses only RAM. Items are unlocked for testing, with no coin or account changes.

Regenerate artwork with Node and sharp using node tools/wardrobe.cjs. The SVGs share a viewBox of -60 -80 300 320. Align (0,0) to the 240px cat canvas and the floor at y=233. Keep transparent padding. Respect the separate head, eye, chest and foreground toy layers. Preserve catalog order across releases because the IDs are saved. Use the original Petopia chevrons for both directions.

### Wardrobe art and controls · 0.1.47
Keep Petopia confirmations consistent. Use the coral X and leaf-green check from the feeding art, both circular with generous tap areas. Keep text labels off these controls. Item names sit directly between the original chevrons. Preserve the existing cat silhouette and eye line. Use full RGB565 and smooth alpha coverage for the wardrobe, including category icons. Each sprite is a sequence of 4-byte runs (count, low/high color bytes, opacity). The generator reads artwork/feed-controls.png, sampled from the feeding board.

### DFW streets field build 0.1.48

The round 2.8C uses /trailhead/dfw-streets.bin when present. Copy the pack
into the existing microSD folder. Preserve the original field map and Petopia
files. With no pack, the previous overview and neighborhood downloads still
work. Regional guidance uses GPS bearing and distance. Select Local test map
before starting an adventure to use the original neighborhood walking graph.
The regional view uses the same four boxes, NFC validation and saved finds.

Generate with Python 3.12, Pillow 10.4 and NumPy using the county ZIPs named
in tools/dfw_streets.py from https://www2.census.gov/geo/tiger/TIGER2025/ROADS/.
Run python3 tools/dfw_streets.py INPUT_DIR dfw-streets.bin and set
dfwAtlas::expectedBytes to the final output size if the dataset changes.
The bounds are -98 to -96 longitude and 32.1 to 33.6 latitude. This is a
regional rectangle, not a county boundary. At level z the map is 768*2^z
pixels square. The directory follows the eight-byte magic and eight RGB565
colors. Each entry is a little-endian uint32 byte offset into the file.
Each 256-square tile contains uint16 runs with length in the upper 12 bits
and a palette index in the lower four. The reader reuses one RGB565 buffer.

Check all levels and the five named cities before building:
c++ -std=c++17 -O3 tests/test-dfw.cpp -o /tmp/test-dfw
/tmp/test-dfw dfw-streets.bin

On device, check cold boot offline, GPS centering, repeated zoom/pan across
tile boundaries, the All DFW filter, and recovery after a missing card.

### Wi-Fi test 0.1.49

Open Trailhead and tap Download map to stream the DFW streets pack to
microSD. Pause leaves verified parts in place. Download map rechecks the
partial file on card and continues at the first missing or damaged part.
The old overview and the local sheet are available from the download screen.
For a rebuild, run python3 tools/pack_dfw_wifi.py dfw-streets.bin
OUTPUT firmware/TrailheadFirstBoot/DfwParts.h on one line. Serve the numbered
files under /firmware/trailhead/maps/dfw-2025a/ as binary with Content-Length.
Keep this path immutable. Use a new path and partial file for a revised pack.
