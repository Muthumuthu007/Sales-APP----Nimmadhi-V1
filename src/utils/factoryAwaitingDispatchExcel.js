import { factorySchemeDetails } from './factoryComplimentary.js';
import { outletLabel } from './outlets.js';
import { factoryProductName } from './saleProductName.js';

const columns = [
  ['Order', 17], ['Outlet', 32], ['Stall', 22], ['Customer', 24],
  ['Phone', 22], ['Address', 48], ['Salesperson', 20], ['Dispatch date', 16],
  ['Item type', 21], ['Product / note', 49], ['Colour / specification', 36],
  ['Complimentary for', 36], ['Ordered', 12], ['Dispatched', 13], ['Pending', 12],
];

export async function downloadAwaitingDispatchExcel(orders, outlets) {
  const { default: ExcelJS } = await import('exceljs/dist/exceljs.min.js');
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Awaiting Dispatch', { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.columns = columns.map(([header, width]) => ({ header, width }));
  const header = sheet.getRow(1);
  header.height = 26;
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF363269' } };
  sheet.autoFilter = 'A1:O1';

  for (const order of orders) {
    const details = [
      String(order.displayId || order.orderId), outletLabel(order.outletId, outlets),
      order.stallName || order.stallId || '', order.customerName || '',
      String(order.customerPhone ?? ''), order.customerAddress || '',
      order.createdByName || '', order.dispatchDate || '',
    ];
    const items = order.dispatchItems || order.items || [];
    const notes = order.unresolvedComplimentary || [];
    const hasComplimentary = items.some(item => item.isComplimentary);
    const schemes = hasComplimentary || notes.length
      ? []
      : (order.items || []).flatMap(item => factorySchemeDetails(order, item).map(entry => entry.scheme));

    for (const item of items) {
      const specs = (order.salesSpecifications || []).filter(spec =>
        String(spec.productId || spec.product_id || '') === String(item.product_id || item.productId || ''),
      );
      const colour = item.isComplimentary ? '' : specs.length
        ? specs.map(spec => [
          String(spec.colour || '').trim() || 'Not specified',
          specs.length > 1 && spec.quantity != null ? `Qty: ${spec.quantity}` : '',
          specs.length > 1 ? spec.size : '',
        ].filter(Boolean).join(' · ')).join('\n')
        : item.colour || 'Not specified';
      const parent = (order.items || []).find(product => product.product_id === item.parentProductId);
      const ordered = Number(item.orderedQty || 0);
      const dispatched = Number(item.dispatchedQty || 0);
      sheet.addRow([
        ...details, item.isComplimentary ? 'Complimentary' : 'Product',
        item.isComplimentary ? item.productName || item.product_id : factoryProductName(order, item),
        colour, item.isComplimentary && item.parentProductId
          ? factoryProductName(order, parent || { productName: item.parentProductId }) : '',
        ordered, dispatched, ordered - dispatched,
      ]);
    }

    notes.forEach(note => sheet.addRow([...details, 'Needs confirmation', note]));
    schemes.forEach(scheme => sheet.addRow([...details, 'Scheme', scheme]));
    if (!items.length && !notes.length && !schemes.length) sheet.addRow(details);
  }

  sheet.eachRow((row, rowNumber) => {
    row.eachCell((cell, column) => {
      cell.alignment = {
        vertical: rowNumber === 1 ? 'middle' : 'top',
        horizontal: column >= 13 ? 'right' : 'left',
        wrapText: column < 13,
      };
    });
  });
  const buffer = await workbook.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'factory-awaiting-dispatch.xlsx';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
