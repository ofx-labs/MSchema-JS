import mysql, { Connection } from 'mysql2/promise';
import { BaseConnector } from './BaseConnector.js';
import { DatabaseConfig, ColumnInfo } from '../types/index.js';

export class MySQLConnector extends BaseConnector {
  private connection: Connection | null = null;

  constructor(config: DatabaseConfig) {
    super(config);
  }

  async connect(): Promise<void> {
    this.connection = await mysql.createConnection({
      host: this.config.host,
      port: this.config.port,
      user: this.config.user || 'root',
      password: this.config.password || '',
    });
  }

  async disconnect(): Promise<void> {
    if (this.connection) {
      await this.connection.end();
      this.connection = null;
    }
  }

  async getDatabases(): Promise<string[]> {
    if (!this.connection) {
      throw new Error('Not connected to database');
    }

    const [rows] = await this.connection.query('SHOW DATABASES');
    return (rows as any[]).map(row => row.Database);
  }

  async getTables(database: string): Promise<string[]> {
    if (!this.connection) {
      throw new Error('Not connected to database');
    }

    const [rows] = await this.connection.query(`SHOW TABLES FROM \`${database}\``);
    const key = `Tables_in_${database}`;
    return (rows as any[]).map(row => row[key]);
  }

  async getColumns(database: string, table: string): Promise<ColumnInfo[]> {
    if (!this.connection) {
      throw new Error('Not connected to database');
    }

    const [rows] = await this.connection.query(
      `SELECT 
        COLUMN_NAME,
        DATA_TYPE,
        COLUMN_TYPE,
        IS_NULLABLE,
        COLUMN_KEY,
        COLUMN_DEFAULT,
        COLUMN_COMMENT
      FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?
      ORDER BY ORDINAL_POSITION`,
      [database, table]
    );

    return (rows as any[]).map(row => ({
      name: row.COLUMN_NAME,
      type: row.COLUMN_TYPE,
      isPrimaryKey: row.COLUMN_KEY === 'PRI',
      nullable: row.IS_NULLABLE === 'YES',
      defaultValue: row.COLUMN_DEFAULT,
      description: row.COLUMN_COMMENT || undefined,
      examples: [],
    }));
  }

  async getSampleData(database: string, table: string, columnName: string, limit: number = 3): Promise<string[]> {
    if (!this.connection) {
      throw new Error('Not connected to database');
    }

    try {
      const [rows] = await this.connection.query(
        `SELECT DISTINCT \`${columnName}\` FROM \`${database}\`.\`${table}\` WHERE \`${columnName}\` IS NOT NULL LIMIT ?`,
        [limit]
      );

      return (rows as any[])
        .map(row => String(row[columnName]))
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
    if (!this.connection) {
      throw new Error('Not connected to database');
    }

    if (tables.length === 0) {
      return new Map();
    }

    // 一次性查询所有表的列信息
    const placeholders = tables.map(() => '?').join(',');
    const [rows] = await this.connection.query(
      `SELECT 
        TABLE_NAME,
        COLUMN_NAME,
        DATA_TYPE,
        COLUMN_TYPE,
        IS_NULLABLE,
        COLUMN_KEY,
        COLUMN_DEFAULT,
        COLUMN_COMMENT,
        ORDINAL_POSITION
      FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = ? AND TABLE_NAME IN (${placeholders})
      ORDER BY TABLE_NAME, ORDINAL_POSITION`,
      [database, ...tables]
    );

    // 按表名分组
    const columnsByTable = new Map<string, ColumnInfo[]>();
    
    for (const row of rows as any[]) {
      const tableName = row.TABLE_NAME;
      const columnInfo: ColumnInfo = {
        name: row.COLUMN_NAME,
        type: row.COLUMN_TYPE,
        isPrimaryKey: row.COLUMN_KEY === 'PRI',
        nullable: row.IS_NULLABLE === 'YES',
        defaultValue: row.COLUMN_DEFAULT,
        description: row.COLUMN_COMMENT || undefined,
        examples: [],
      };

      if (!columnsByTable.has(tableName)) {
        columnsByTable.set(tableName, []);
      }
      columnsByTable.get(tableName)!.push(columnInfo);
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
    if (!this.connection) {
      throw new Error('Not connected to database');
    }

    const result = new Map<string, Map<string, string[]>>();

    // 为每个表构建 UNION ALL 查询
    const queries: string[] = [];
    const tableColumnPairs: Array<{ table: string; column: string }> = [];

    for (const [tableName, columns] of tableColumns.entries()) {
      for (const columnName of columns) {
        queries.push(
          `(SELECT '${tableName}' as _table_name, '${columnName}' as _column_name, 
           CAST(\`${columnName}\` AS CHAR) as _value
           FROM \`${database}\`.\`${tableName}\`
           WHERE \`${columnName}\` IS NOT NULL
           LIMIT ${limit})`
        );
        tableColumnPairs.push({ table: tableName, column: columnName });
      }
    }

    if (queries.length === 0) {
      return result;
    }

    try {
      // 使用 UNION ALL 合并所有查询
      const unionQuery = queries.join(' UNION ALL ');
      const [rows] = await this.connection.query(unionQuery);

      // 整理结果
      for (const row of rows as any[]) {
        const tableName = row._table_name;
        const columnName = row._column_name;
        const value = String(row._value);

        if (!result.has(tableName)) {
          result.set(tableName, new Map());
        }
        const tableMap = result.get(tableName)!;
        
        if (!tableMap.has(columnName)) {
          tableMap.set(columnName, []);
        }
        
        const examples = tableMap.get(columnName)!;
        if (value && value !== 'null' && value !== '' && examples.length < limit) {
          examples.push(value);
        }
      }
    } catch (error) {
      console.warn(`Failed to get batch sample data:`, error);
    }

    return result;
  }
}
