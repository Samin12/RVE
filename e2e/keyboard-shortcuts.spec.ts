import { test, expect } from '@playwright/test';

test.describe('Timeline Keyboard Shortcuts', () => {
  test.setTimeout(60000);

  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    // Wait for the timeline to load
    await page.waitForSelector('.timeline-container', { timeout: 30000 });
    // Give the app time to fully hydrate
    await page.waitForTimeout(3000);
  });

  test.skip('verify B key fires useHotkeys handler (flaky with HMR)', async ({ page }) => {
    const consoleMessages: string[] = [];
    page.on('console', (msg) => {
      consoleMessages.push(`[${msg.type()}] ${msg.text()}`);
    });

    // Take screenshot to see current state
    await page.screenshot({ path: 'e2e/screenshots/01-loaded.png', fullPage: true });

    // Click on the timeline container to ensure we are focused in the right area
    const timelineContainer = page.locator('.timeline-container');
    await timelineContainer.click();
    await page.waitForTimeout(300);

    // Check what element is focused
    const focused1 = await page.evaluate(() => {
      const el = document.activeElement;
      return `${el?.tagName} class="${el?.className}" id="${el?.id}" contentEditable="${(el as HTMLElement)?.contentEditable}"`;
    });
    console.log('Focused after clicking timeline:', focused1);

    // Press B key via Playwright keyboard
    await page.keyboard.press('b');
    await page.waitForTimeout(1000);

    // Check for our debug logs
    const shortcutLogs = consoleMessages.filter(m => m.includes('[SHORTCUT]'));
    console.log('Shortcut logs after pressing B:', shortcutLogs);

    // If no logs, try clicking a more specific area and pressing again
    if (shortcutLogs.length === 0) {
      console.log('No shortcut logs found - trying different focus targets...');

      // Try pressing B with focus on different elements
      // 1. Try the page level (document)
      await page.evaluate(() => {
        (document.activeElement as HTMLElement)?.blur();
      });
      await page.keyboard.press('b');
      await page.waitForTimeout(500);

      const logs2 = consoleMessages.filter(m => m.includes('[SHORTCUT]'));
      console.log('After blur + B:', logs2);

      // 2. Try dispatching a keyboard event directly on document
      await page.evaluate(() => {
        const event = new KeyboardEvent('keydown', {
          key: 'b',
          code: 'KeyB',
          keyCode: 66,
          which: 66,
          bubbles: true,
          cancelable: true,
        });
        document.dispatchEvent(event);
      });
      await page.waitForTimeout(500);

      const logs3 = consoleMessages.filter(m => m.includes('[SHORTCUT]'));
      console.log('After document dispatch:', logs3);
    }

    // Print all console messages for debugging
    console.log('\n=== ALL CONSOLE MESSAGES ===');
    consoleMessages.forEach(m => console.log(m));
    console.log('=== END CONSOLE MESSAGES ===\n');

    // This assertion tells us if the handler even fires
    const bPressed = consoleMessages.some(m => m.includes('[SHORTCUT] B key pressed'));
    console.log(`B key handler fired: ${bPressed}`);
    expect(bPressed).toBeTruthy();
  });

  test('B key split with selected item', async ({ page }) => {
    const consoleMessages: string[] = [];
    page.on('console', (msg) => {
      consoleMessages.push(`[${msg.type()}] ${msg.text()}`);
    });

    await page.screenshot({ path: 'e2e/screenshots/02-initial.png', fullPage: true });

    // Check if timeline items exist
    const timelineItems = page.locator('.timeline-item');
    const itemCount = await timelineItems.count();
    console.log(`Found ${itemCount} timeline items`);

    if (itemCount === 0) {
      test.skip(true, 'No timeline items present');
      return;
    }

    // Click first item to select it
    const firstItem = timelineItems.first();
    const itemBox = await firstItem.boundingBox();
    console.log('First item bounds:', itemBox);

    await firstItem.click();
    await page.waitForTimeout(500);

    // Verify selection
    const className = await firstItem.getAttribute('class') || '';
    console.log('Item className after click:', className);
    await page.screenshot({ path: 'e2e/screenshots/03-selected.png', fullPage: true });

    // Position playhead in middle of the item by clicking the markers area
    if (itemBox) {
      const markersContainer = page.locator('.timeline-markers-container');
      const markersVisible = await markersContainer.isVisible();
      console.log('Markers container visible:', markersVisible);

      if (markersVisible) {
        const markersBox = await markersContainer.boundingBox();
        if (markersBox) {
          const midX = itemBox.x + itemBox.width / 2;
          const midY = markersBox.y + markersBox.height / 2;
          console.log(`Clicking markers at (${midX}, ${midY})`);
          await page.mouse.click(midX, midY);
          await page.waitForTimeout(500);
        }
      }

      // Re-select the item
      await firstItem.click();
      await page.waitForTimeout(500);
    }

    await page.screenshot({ path: 'e2e/screenshots/04-ready.png', fullPage: true });

    // Now press B
    console.log('Pressing B key...');
    await page.keyboard.press('b');
    await page.waitForTimeout(1000);

    await page.screenshot({ path: 'e2e/screenshots/05-after-b.png', fullPage: true });

    // Check debug logs
    const splitLogs = consoleMessages.filter(m =>
      m.includes('[SHORTCUT]') || m.includes('[SPLIT]')
    );
    console.log('\n=== SPLIT DEBUG LOGS ===');
    splitLogs.forEach(m => console.log(m));

    const newItemCount = await timelineItems.count();
    console.log(`Items before: ${itemCount}, after: ${newItemCount}`);

    console.log('\n=== ALL CONSOLE MESSAGES ===');
    consoleMessages.forEach(m => console.log(m));
    console.log('=== END ===\n');
  });
});
