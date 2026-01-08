import { TableInfo, ColumnInfo } from '../types/index.js';

export class Table {
  private tableInfo: TableInfo;

  constructor(tableInfo: TableInfo) {
    this.tableInfo = tableInfo;
  }

  getName(): string {
    return this.tableInfo.name;
  }

  getColumns(): ColumnInfo[] {
    return this.tableInfo.columns;
  }

  getColumn(columnName: string): ColumnInfo | undefined {
    return this.tableInfo.columns.find(col => col.name === columnName);
  }

  /**
   * 格式化为字符串
   * 格式：#Table: {tableName} [(columnName: columnType, [Primary Key, ] [desc,] Examples: [a1, a2 ,a3])]
   */
  toString(): string {
    const columns = this.tableInfo.columns.map(col => {
      let columnStr = `${col.name}: ${col.type}`;
      
      const attributes: string[] = [];
      
      if (col.isPrimaryKey) {
        attributes.push('Primary Key');
      }
      
      if (col.description) {
        attributes.push(col.description);
      }
      
      if (col.examples && col.examples.length > 0) {
        attributes.push(`Examples: [${col.examples.join(', ')}]`);
      }
      
      if (attributes.length > 0) {
        columnStr += `, ${attributes.join(', ')}`;
      }
      
      return '(' + columnStr + ')';
    }).join(',\n ');

    return `# Table: ${this.tableInfo.name} \n [${columns}]`;
  }

  toJSON(): TableInfo {
    return this.tableInfo;
  }
}
