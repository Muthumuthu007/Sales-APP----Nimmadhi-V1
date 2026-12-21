import { useState } from 'react';
import { Button } from './ui/Button';

export default function OutletStockDownload({ items = [], outletId, date }) {
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');
  const rows = items
    .map(item => [item.productName || item.productId || 'Product name unavailable', Number(item.closingQty)])
    .filter(([, quantity]) => Number.isFinite(quantity) && quantity > 0);

  async function download() {
    setDownloading(true);
    setError('');
    try {
      const { default: ExcelJS } = await import('exceljs/dist/exceljs.min.js');
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Outlet Stock', { views: [{ state: 'frozen', ySplit: 1 }] });
      sheet.columns = [{ header: 'Product Name', width: 64 }, { header: 'Quantity', width: 14 }];
      sheet.getRow(1).font = { bold: true };
      sheet.addRows(rows);
      sheet.pageSetup.fitToPage = true;
      sheet.pageSetup.fitToWidth = 1;
      sheet.pageSetup.fitToHeight = 0;
      sheet.pageSetup.printTitlesRow = '1:1';

      const buffer = await workbook.xlsx.writeBuffer();
      const url = URL.createObjectURL(new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `stock-${outletId}-${date}.xlsx`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError('Could not download the stock list. Please try again.');
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div>
      <Button type="button" variant="secondary" disabled={downloading || !rows.length} onClick={download}>
        {downloading ? 'Preparing Excel…' : 'Download Stock Excel'}
      </Button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
