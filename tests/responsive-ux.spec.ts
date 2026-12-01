import { test, expect } from '@playwright/test';

const MOCK_USER = {
  id: 'user-admin',
  username: 'admin',
  name: 'เจ้าหน้าที่ศูนย์บริการ IT Support',
  role: 'admin',
  roleLabelTh: 'เจ้าหน้าที่ IT Support (Admin)',
  avatarColor: 'bg-blue-600',
};

const TABS = [
  { id: 'dashboard', navText: null },
  { id: 'service-request', navText: 'แจ้งซ่อม / ขอรับบริการ IT' },
  { id: 'work-time-group-1', navText: 'ลงเวลา: ช่างวันจันทร์ (2 คน)' },
  { id: 'work-photos', navText: 'คลังภาพการทำงาน' },
  { id: 'history', navText: 'ติดตามสถานะซ่อมและประวัติ' },
  { id: 'setup', navText: 'ตั้งค่า Google Sheets' },
];

test.describe('Cross-Platform Responsive UX Audit', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript((user) => {
      localStorage.setItem('it_support_auth_user_v1', JSON.stringify(user));
    }, MOCK_USER);
  });

  test('audit layout, header density, overflow, and touch targets across pages', async ({ page }, testInfo) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(600);

    const projectName = testInfo.project.name;

    for (const tab of TABS) {
      if (tab.navText) {
        const menuBtn = page.locator('header button[aria-label="เปิดแถบเมนูนำทางหลัก"]');
        await expect(menuBtn).toBeVisible();
        await menuBtn.click();
        await page.waitForTimeout(250);
        const navBtn = page.getByRole('button', { name: new RegExp(tab.navText.replace(/[()]/g, '\\$&')) }).first();
        await expect(navBtn).toBeVisible();
        await navBtn.click();
        await page.waitForTimeout(350);
      }

      const metrics = await page.evaluate(() => {
        const docOverflow = document.documentElement.scrollWidth - window.innerWidth;
        const header = document.querySelector('header');
        const headerButtons = header
          ? Array.from(header.querySelectorAll('button')).filter((b) => {
              const r = b.getBoundingClientRect();
              return r.width > 0 && r.height > 0;
            })
          : [];
        const brandTitle = header?.querySelector('.font-bold');
        const brandTruncated = brandTitle
          ? brandTitle.scrollWidth > brandTitle.clientWidth + 2
          : false;

        const mobileBottomNav = document.querySelector('nav[aria-label="แถบเมนูลัดด้านล่างสำหรับมือถือ"]');
        const hasBottomNav = mobileBottomNav
          ? mobileBottomNav.getBoundingClientRect().height > 0
          : false;

        return {
          docOverflow,
          headerButtonCount: headerButtons.length,
          headerLabels: headerButtons.map((b) => (b.getAttribute('aria-label') || b.textContent || '').trim().slice(0, 28)),
          brandTruncated,
          hasBottomNav,
        };
      });

      console.log(`[${projectName}][${tab.id}]`, JSON.stringify(metrics));
      expect(metrics.docOverflow, `Horizontal overflow on ${projectName}/${tab.id}`).toBeLessThanOrEqual(2);
      expect(metrics.brandTruncated, `Brand title truncated on ${projectName}/${tab.id}`).toBe(false);
      if (projectName === 'mobile') {
        expect(metrics.headerButtonCount, 'Mobile header should stay clean with only Brand + Burger Menu').toBe(2);
        expect(metrics.hasBottomNav, 'Mobile should display thumbs-first bottom navigation bar').toBe(true);
      } else {
        expect(metrics.hasBottomNav, `${projectName} should hide mobile bottom nav`).toBe(false);
      }
    }
  });
});
