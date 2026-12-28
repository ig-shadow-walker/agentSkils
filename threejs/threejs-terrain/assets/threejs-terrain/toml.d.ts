export type Value = string | number | boolean | Value[] | Table;
export interface Table {
    [key: string]: Value;
}
/** Parses TOML text, saying the line of the first mistake. */
export declare function parseToml(text: string): Table;
