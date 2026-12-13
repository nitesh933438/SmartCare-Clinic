import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { en } from '../../src/locales/en';
import { hi } from '../../src/locales/hi';

function collectSourceFiles(dirPath: string): string[] {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(full));
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

function flattenLocaleKeys(
  obj: Record<string, unknown>,
  prefix = ''
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      Object.assign(result, flattenLocaleKeys(val as Record<string, unknown>, fullKey));
    } else {
      result[fullKey] = val;
    }
  }
  return result;
}

describe('Phase G — UI/UX, Accessibility, Responsive & Print Compatibility', () => {
  const srcRoot = path.resolve(process.cwd(), 'src');

  it('1. Enforces complete recursive key parity and non-empty strings across English and Hindi locales (including shell navigation)', () => {
    const enFlat = flattenLocaleKeys(en as unknown as Record<string, unknown>);
    const hiFlat = flattenLocaleKeys(hi as unknown as Record<string, unknown>);

    const enKeys = Object.keys(enFlat);
    const hiKeys = Object.keys(hiFlat);

    expect(enKeys.length).toBeGreaterThanOrEqual(630);
    expect(hiKeys.filter((k) => !(k in enFlat))).toEqual([]);
    expect(enKeys.filter((k) => !(k in hiFlat))).toEqual([]);

    const emptyEn = enKeys.filter((k) => String(enFlat[k] ?? '').trim() === '');
    const emptyHi = hiKeys.filter((k) => String(hiFlat[k] ?? '').trim() === '');
    expect(emptyEn).toEqual([]);
    expect(emptyHi).toEqual([]);

    expect(Object.keys(en.shell.sidebarGroups)).toHaveLength(7);
    expect(Object.keys(hi.shell.sidebarGroups)).toHaveLength(7);
    expect(Object.keys(en.shell.mobileNav)).toHaveLength(5);
    expect(Object.keys(hi.shell.mobileNav)).toHaveLength(5);
  });

  it('2. Defines global :focus-visible outline, prefers-reduced-motion safeguard, and @media print rules in src/index.css', () => {
    const cssPath = path.join(srcRoot, 'index.css');
    const css = fs.readFileSync(cssPath, 'utf8');

    expect(css).toContain(':focus-visible');
    expect(css).toContain('prefers-reduced-motion: reduce');
    expect(css).toContain('@media print');
  });

  it('3. Ensures App shell, Sidebar, Topbar, SearchModal, and PatientPortalShell implement skip links, landmarks, keyboard shortcuts, and dialog ARIA', () => {
    const appTsx = fs.readFileSync(path.join(srcRoot, 'App.tsx'), 'utf8');
    const sidebarTsx = fs.readFileSync(path.join(srcRoot, 'components/layout/Sidebar.tsx'), 'utf8');
    const topbarTsx = fs.readFileSync(path.join(srcRoot, 'components/layout/Topbar.tsx'), 'utf8');
    const searchTsx = fs.readFileSync(path.join(srcRoot, 'components/layout/SearchModal.tsx'), 'utf8');
    const portalTsx = fs.readFileSync(
      path.join(srcRoot, 'components/patientPortal/PatientPortalShell.tsx'),
      'utf8'
    );
    const langCtxTsx = fs.readFileSync(
      path.join(srcRoot, 'context/LanguageContext.tsx'),
      'utf8'
    );

    expect(appTsx).toContain('#main-content');
    expect(appTsx).toContain('id="main-content"');
    expect(appTsx).toContain("e.key !== '/'");
    expect(appTsx).toContain('aria-label={t.shell.mobileNavigation}');
    expect(appTsx).toContain('print:hidden');

    expect(sidebarTsx).toContain('aria-label={t.shell.primaryNavigation}');
    expect(sidebarTsx).toContain("aria-current={isActive ? 'page' : undefined}");
    expect(sidebarTsx).toContain("e.key === 'Escape'");
    expect(sidebarTsx).toContain('print:hidden');

    expect(topbarTsx).toContain("e.key === 'Escape'");
    expect(topbarTsx).toContain('aria-haspopup="menu"');
    expect(topbarTsx).toContain('max-w-[calc(100vw-1rem)]');
    expect(topbarTsx).toContain('print:hidden');

    expect(searchTsx).toContain('role="dialog"');
    expect(searchTsx).toContain('aria-modal="true"');

    expect(portalTsx).toContain('#main-content');
    expect(portalTsx).toContain("aria-current={isActive ? 'page' : undefined}");
    expect(portalTsx).toContain('print:hidden');

    expect(langCtxTsx).toContain("'smartcare_language'");
    expect(langCtxTsx).toContain('window.localStorage.getItem(LANGUAGE_STORAGE_KEY)');
    expect(langCtxTsx).toContain('document.documentElement.lang = language');
  });

  it('4. Wraps every <table> across src/ in a horizontal scroll container (overflow-x-auto or overflow-auto)', () => {
    const files = collectSourceFiles(srcRoot);
    let tableCount = 0;
    const unwrapped: string[] = [];

    for (const file of files) {
      const lines = fs.readFileSync(file, 'utf8').split('\n');
      lines.forEach((line, idx) => {
        if (line.includes('<table')) {
          tableCount++;
          const contextWindow = lines.slice(Math.max(0, idx - 6), idx + 1).join('\n');
          if (
            !contextWindow.includes('overflow-x-auto') &&
            !contextWindow.includes('overflow-auto')
          ) {
            unwrapped.push(`${path.relative(srcRoot, file)}:${idx + 1}`);
          }
        }
      });
    }

    expect(tableCount).toBeGreaterThanOrEqual(170);
    expect(unwrapped).toEqual([]);
  });

  it('5. Converts core interactive cards, KPI tiles, and print modals to accessible keyboard/dialog patterns', () => {
    const kpiDashboard = fs.readFileSync(
      path.join(srcRoot, 'components/dashboard/RoleDashboardViews.tsx'),
      'utf8'
    );
    const biCharts = fs.readFileSync(
      path.join(srcRoot, 'components/analytics/BiCharts.tsx'),
      'utf8'
    );
    const invoiceModal = fs.readFileSync(
      path.join(srcRoot, 'components/billing/InvoiceModal.tsx'),
      'utf8'
    );
    const rxModal = fs.readFileSync(
      path.join(srcRoot, 'components/consultations/PrescriptionPrintModal.tsx'),
      'utf8'
    );
    const finModal = fs.readFileSync(
      path.join(srcRoot, 'components/finance/PrintableFinancialReportModal.tsx'),
      'utf8'
    );
    const labModal = fs.readFileSync(
      path.join(srcRoot, 'components/laboratory/DiagnosticReportPrintModal.tsx'),
      'utf8'
    );
    const clinicalSafety = fs.readFileSync(
      path.join(srcRoot, 'pages/ClinicalSafetyPage.tsx'),
      'utf8'
    );

    expect(kpiDashboard).toContain('<button');
    expect(kpiDashboard).toContain('onClick={onClick}');
    expect(biCharts).toContain('group-focus-within:opacity-100');
    expect(biCharts).toContain('aria-label={summaryLabel}');

    for (const modalSource of [invoiceModal, rxModal, finModal, labModal]) {
      expect(modalSource).toContain('role="dialog"');
      expect(modalSource).toContain('aria-modal="true"');
      expect(modalSource).toContain("e.key === 'Escape'");
      expect(modalSource).toContain('print:overflow-visible');
    }

    expect(clinicalSafety).toContain('role="button"');
    expect(clinicalSafety).toContain('tabIndex={0}');
    expect(clinicalSafety).toContain('onKeyDown=');
  });

  it('6. Ensures dark-mode support is present across all full clinical and operational pages or delegated compliance panels', () => {
    const pagesDir = path.join(srcRoot, 'pages');
    const panelsDir = path.join(srcRoot, 'components');
    const pageFiles = collectSourceFiles(pagesDir);

    const lowDarkPages = pageFiles.filter((file) => {
      const content = fs.readFileSync(file, 'utf8');
      const count = (content.match(/dark:/g) || []).length;
      return count < 10;
    });

    // Only the 5 thin wrapper pages delegate to *Panels.tsx components
    const expectedDelegates = new Set([
      'ElectricalSafetyPage.tsx',
      'EmergencyCartsPage.tsx',
      'EmergencyCoordinationPage.tsx',
      'MedicalGasPage.tsx',
      'WaterSafetyPage.tsx',
    ]);
    for (const f of lowDarkPages) {
      expect(expectedDelegates.has(path.basename(f))).toBe(true);
    }

    const panelFiles = [
      'electricalSafety/ElectricalSafetyPanels.tsx',
      'emergencyCarts/EmergencyCartsPanels.tsx',
      'emergencyCoordination/EmergencyCoordinationPanels.tsx',
      'medicalGas/MedicalGasPanels.tsx',
      'waterSafety/WaterSafetyPanels.tsx',
    ];
    for (const rel of panelFiles) {
      const altRel = rel.startsWith('electricalSafety/')
        ? 'medicalElectricalSafety/ElectricalSafetyPanels.tsx'
        : rel;
      const content = fs.readFileSync(path.join(panelsDir, altRel), 'utf8');
      expect((content.match(/dark:/g) || []).length).toBeGreaterThanOrEqual(100);
    }
  });
});
