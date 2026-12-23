/**
 * Shares pieces between rows that are about equally wide. Returns the number of
 * the first piece of every row.
 */
export function breakRows(
  widths: number[],
  mayBreakBefore: (piece: number) => boolean,
  rows: number,
): number[] {
  const total = widths.reduce((sum, width) => sum + width, 0);
  const starts = [0];
  let filled = 0;
  widths.forEach((width, piece) => {
    const goal = (total * starts.length) / rows;
    // Break where the edge comes closest to an equal share.
    if (
      starts.length < rows &&
      piece > starts[starts.length - 1]! &&
      mayBreakBefore(piece) &&
      filled + width / 2 > goal
    ) {
      starts.push(piece);
    }
    filled += width;
  });
  return starts;
}
