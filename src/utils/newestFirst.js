export function newestFirst(rows, ...dateFields) {
  const timestamp = (row) => dateFields
    .map(field => Date.parse(row[field]))
    .find(Number.isFinite) ?? Number.NEGATIVE_INFINITY;

  return [...rows].sort((first, second) => timestamp(second) - timestamp(first));
}
