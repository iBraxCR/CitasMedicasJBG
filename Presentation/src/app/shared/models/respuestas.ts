export interface Paginacion {
  offset: number;
  limit: number;
  total: number;
}
export interface RespuestaLista<T> {
  data: T[];
  pagination: Paginacion;
}
export interface RespuestaItem<T> {
  data: T | null;
}
