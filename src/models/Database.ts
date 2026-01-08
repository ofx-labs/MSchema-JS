import { DatabaseInfo } from '../types/index.js';
import { Table } from './Table.js';

export class Database {
  private databaseInfo: DatabaseInfo;
  private tables: Map<string, Table>;

  constructor(databaseInfo: DatabaseInfo) {
    this.databaseInfo = databaseInfo;
    this.tables = new Map();
    
    // 初始化所有表
    for (const tableInfo of databaseInfo.tables) {
      this.tables.set(tableInfo.name, new Table(tableInfo));
    }
  }

  getId(): string {
    return this.databaseInfo.id;
  }

  getName(): string {
    return this.databaseInfo.name;
  }

  getSchema(): string | undefined {
    return this.databaseInfo.schema;
  }

  getTableNames(): string[] {
    return Array.from(this.tables.keys());
  }

  getTable(tableName: string): Table | undefined {
    return this.tables.get(tableName);
  }

  getAllTables(): Table[] {
    return Array.from(this.tables.values());
  }

  /**
   * 格式化为字符串
   * 格式：[DB_ID] {dbname} \n [Schema] \n #Table: {tableName} [(columnName: columnType, [Primary Key, ] [desc,] Examples: [a1, a2 ,a3])]
   */
  toString(): string {
    const lines: string[] = [];
    
    // 添加数据库 ID 和名称
    lines.push(`[DB_ID] ${this.databaseInfo.name}`);
    
    // 添加 Schema
    lines.push(`[Schema]`);
    
    // 添加所有表
    for (const table of this.tables.values()) {
      lines.push(table.toString());
    }
    
    return lines.join('\n');
  }

  toJSON(): DatabaseInfo {
    return this.databaseInfo;
  }
}
