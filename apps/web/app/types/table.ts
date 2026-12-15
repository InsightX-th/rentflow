export interface DataColumn<Row> {
  key: string;
  label: string;
  align?: "right";
  /** Text shown when there is no cell slot; also enables sorting. */
  value?: (row: Row) => string | number | null | undefined;
}
