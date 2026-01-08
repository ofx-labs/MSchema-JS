import Database from 'better-sqlite3';
import { BaseConnector } from './BaseConnector.js';
import { DatabaseConfig, ColumnInfo } from '../types/index.js';

export class SQLiteConnector extends BaseConnector {
  private db: Database.Database | null = null;

  constructor(config: DatabaseConfig) {
    super(config);
  }

  async connect(): Promise<void> {
    if (!this.config.database) {
      throw new Error('SQLite requires database path in config.database');
    }
    this.db = new Database(this.config.database);
  }

  async disconnect(): Promise<void> {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }

  async getDatabases(): Promise<string[]> {
    // SQLite 只有一个数据库文件，返回文件名
    return [this.config.database || 'main'];
  }

  async getTables(database: string): Promise<string[]> {
    if (!this.db) {
      throw new Error('Not connected to database');
    }

    const rows = this.db.prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
    ).all();

    return rows.map((row: any) => row.name);
  }

  async getColumns(database: string, table: string): Promise<ColumnInfo[]> {
    if (!this.db) {
      throw new Error('Not connected to database');
    }

    const rows = this.db.prepare(`PRAGMA table_info(${table})`).all();

    return rows.map((row: any) => ({
      name: row.name,
      type: row.type,
      isPrimaryKey: row.pk === 1,
      nullable: row.notnull === 0,
      defaultValue: row.dflt_value,
      examples: [],
    }));
  }

  async getSampleData(database: string, table: string, columnName: string, limit: number = 3): Promise<string[]> {
    if (!this.db) {
      throw new Error('Not connected to database');
    }

    try {
      const rows = this.db.prepare(
        `SELECT DISTINCT "${columnName}" FROM "${table}" WHERE "${columnName}" IS NOT NULL LIMIT ?`
      ).all(limit);

      return rows
        .map((row: any) => String(row[columnName]))
        .filter(val => val !== 'null' && val !== '');
    } catch (error) {
      console.warn(`Failed to get sample data for ${database}.${table}.${columnName}:`, error);
      return [];
    }
  }

  /**
   * 批量获取数据库中所有表的列信息（优化性能）
   * @param database 数据库名
   * @param tables 表名列表
   * @returns 按表名分组的列信息 Map
   */
  async getColumnsForAllTables(database: string, tables: string[]): Promise<Map<string, ColumnInfo[]>> {
    if (!this.db) {
      throw new Error('Not connected to database');
    }

    if (tables.length === 0) {
      return new Map();
    }

    // SQLite 需要对每个表调用 PRAGMA，但可以同步执行（better-sqlite3 是同步的）
    const columnsByTable = new Map<string, ColumnInfo[]>();
    
    for (const tableName of tables) {
      try {
        const rows = this.db.prepare(`PRAGMA table_info(${tableName})`).all();
        
        const columns = rows.map((row: any) => ({
          name: row.name,
          type: row.type,
          isPrimaryKey: row.pk === 1,
          nullable: row.notnull === 0,
          defaultValue: row.dflt_value,
          examples: [],
        }));

        columnsByTable.set(tableName, columns);
      } catch (error) {
        console.warn(`Failed to get columns for table ${tableName}:`, error);
        columnsByTable.set(tableName, []);
      }
    }

    return columnsByTable;
  }

  /**
   * 批量获取多个表的所有列的示例数据（优化性能）
   * @param database 数据库名
   * @param tableColumns 表和列的映射 Map<tableName, columnNames[]>
   * @param limit 每列获取的示例数量
   * @returns 嵌套 Map: Map<tableName, Map<columnName, examples[]>>
   */
  async getSampleDataBatch(
    database: string,
    tableColumns: Map<string, string[]>,
    limit: number = 3
  ): Promise<Map<string, Map<string, string[]>>> {
    if (!this.db) {
      throw new Error('Not connected to database');
    }

    const result = new Map<string, Map<string, string[]>>();

    // SQLite (better-sqlite3) 是同步的，但我们仍然批量处理以保持接口一致
    for (const [tableName, columns] of tableColumns.entries()) {
      const tableMap = new Map<string, string[]>();
      result.set(tableName, tableMap);

      for (const columnName of columns) {
        try {
          const rows = this.db.prepare(
            `SELECT DISTINCT "${columnName}" FROM "${tableName}" WHERE "${columnName}" IS NOT NULL LIMIT ?`
          ).all(limit);

          const examples = rows
            .map((row: any) => String(row[columnName]))
            .filter(val => val && val !== 'null' && val !== '');

          tableMap.set(columnName, examples);
        } catch (error) {
          console.warn(`Failed to get sample data for ${tableName}.${columnName}:`, error);
          tableMap.set(columnName, []);
        }
      }
    }

    return result;
  }
}
