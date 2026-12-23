import { useContext, useState } from 'react';
import { Button } from './ui/Button';
import { ProductMrpContext } from '../context/ProductMrpContext';

const codeOrder = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

export default function OutletStockDownload({ items = [], outletId, date }) {
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');
  const { productCodes, loading: catalogueLoading, error: catalogueError } = useContext(ProductMrpContext);
  const rows = items
    .map(item => {
      const productId = item.productId || item.product_id;
      return {
        name: item.productName || item.product_name || productId || 'Product name unavailable',
        quantity: Number(item.closingQty),
        code: String(item.productCode ?? item.product_code ?? '').trim()
          || String(productCodes?.get(String(productId)) ?? '').trim(),
      };
    })
    .filter(({ quantity }) => Number.isFinite(quantity) && quantity > 0);
  const needsCatalogue = rows.some(row => !row.code);

  async function download() {
    setDownloading(true);
    setError('');
    try {
      const { default: ExcelJS } = await import('exceljs/dist/exceljs.min.js');
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Outlet Stock', { views: [{ state: 'frozen', ySplit: 1 }] });
      sheet.columns = [{ header: 'Product Name', width: 64 }, { header: 'Quantity', width: 14 }];
      sheet.getRow(1).font = { bold: true };
      const sorted = [...rows].sort((first, second) => {
        if (Boolean(first.code) !== Boolean(second.code)) return first.code ? -1 : 1;
        return codeOrder.compare(first.code, second.code) || codeOrder.compare(first.name, second.name);
      });
      sheet.addRows(sorted.map(({ name, quantity }) => [name, quantity]));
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
      <Button type="button" variant="secondary" disabled={downloading || !rows.length || (needsCatalogue && (catalogueLoading || catalogueError))} onClick={download}>
        {downloading ? 'Preparing Excel…' : needsCatalogue && catalogueLoading ? 'Loading product codes…' : 'Download Stock Excel'}
      </Button>
      {needsCatalogue && catalogueError && <p role="alert">Product codes are unavailable. Refresh the page to retry.</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
