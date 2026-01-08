import { Client } from 'pg';
import { BaseConnector } from './BaseConnector.js';
import { DatabaseConfig, ColumnInfo } from '../types/index.js';

export class PostgreSQLConnector extends BaseConnector {
  private client: Client | null = null;

  constructor(config: DatabaseConfig) {
    super(config);
  }

  async connect(): Promise<void> {
    this.client = new Client({
      host: this.config.host,
      port: this.config.port,
      user: this.config.user || 'postgres',
      password: this.config.password || '',
      database: this.config.database || 'postgres',
    });
    await this.client.connect();
  }

  async disconnect(): Promise<void> {
    if (this.client) {
      await this.client.end();
      this.client = null;
    }
  }

  async getDatabases(): Promise<string[]> {
    if (!this.client) {
      throw new Error('Not connected to database');
    }

    const result = await this.client.query(
      'SELECT datname FROM pg_database WHERE datistemplate = false'
    );
    return result.rows.map(row => row.datname);
  }

  async getTables(database: string): Promise<string[]> {
    if (!this.client) {
      throw new Error('Not connected to database');
    }

    const result = await this.client.query(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public'`
    );
    return result.rows.map(row => row.tablename);
  }

  async getColumns(database: string, table: string): Promise<ColumnInfo[]> {
    if (!this.client) {
      throw new Error('Not connected to database');
    }

    const result = await this.client.query(
      `SELECT 
        c.column_name,
        c.data_type,
        c.udt_name,
        c.is_nullable,
        c.column_default,
        tc.constraint_type,
        pgd.description
      FROM information_schema.columns c
      LEFT JOIN information_schema.key_column_usage kcu 
        ON c.table_name = kcu.table_name AND c.column_name = kcu.column_name
      LEFT JOIN information_schema.table_constraints tc 
        ON kcu.constraint_name = tc.constraint_name AND tc.constraint_type = 'PRIMARY KEY'
      LEFT JOIN pg_catalog.pg_statio_all_tables st
        ON c.table_name = st.relname
      LEFT JOIN pg_catalog.pg_description pgd
        ON pgd.objoid = st.relid AND pgd.objsubid = c.ordinal_position
      WHERE c.table_name = $1
      ORDER BY c.ordinal_position`,
      [table]
    );

    return result.rows.map(row => ({
      name: row.column_name,
      type: row.data_type,
      isPrimaryKey: row.constraint_type === 'PRIMARY KEY',
      nullable: row.is_nullable === 'YES',
      defaultValue: row.column_default,
      description: row.description || undefined,
      examples: [],
    }));
  }

  async getSampleData(database: string, table: string, columnName: string, limit: number = 3): Promise<string[]> {
    if (!this.client) {
      throw new Error('Not connected to database');
    }

    try {
      const result = await this.client.query(
        `SELECT DISTINCT "${columnName}" FROM "${table}" WHERE "${columnName}" IS NOT NULL LIMIT $1`,
        [limit]
      );

      return result.rows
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
    if (!this.client) {
      throw new Error('Not connected to database');
    }

    if (tables.length === 0) {
      return new Map();
    }

    // 一次性查询所有表的列信息
    const result = await this.client.query(
      `SELECT 
        c.table_name,
        c.column_name,
        c.data_type,
        c.udt_name,
        c.is_nullable,
        c.column_default,
        c.ordinal_position,
        tc.constraint_type,
        pgd.description
      FROM information_schema.columns c
      LEFT JOIN information_schema.key_column_usage kcu 
        ON c.table_name = kcu.table_name AND c.column_name = kcu.column_name
      LEFT JOIN information_schema.table_constraints tc 
        ON kcu.constraint_name = tc.constraint_name AND tc.constraint_type = 'PRIMARY KEY'
      LEFT JOIN pg_catalog.pg_statio_all_tables st
        ON c.table_name = st.relname
      LEFT JOIN pg_catalog.pg_description pgd
        ON pgd.objoid = st.relid AND pgd.objsubid = c.ordinal_position
      WHERE c.table_name = ANY($1)
      ORDER BY c.table_name, c.ordinal_position`,
      [tables]
    );

    // 按表名分组
    const columnsByTable = new Map<string, ColumnInfo[]>();
    
    for (const row of result.rows) {
      const tableName = row.table_name;
      const columnInfo: ColumnInfo = {
        name: row.column_name,
        type: row.data_type,
        isPrimaryKey: row.constraint_type === 'PRIMARY KEY',
        nullable: row.is_nullable === 'YES',
        defaultValue: row.column_default,
        description: row.description || undefined,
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
    if (!this.client) {
      throw new Error('Not connected to database');
    }

    const result = new Map<string, Map<string, string[]>>();

    // 为每个表构建 UNION ALL 查询
    const queries: string[] = [];

    for (const [tableName, columns] of tableColumns.entries()) {
      for (const columnName of columns) {
        queries.push(
          `SELECT '${tableName}' as _table_name, '${columnName}' as _column_name, 
           "${columnName}"::text as _value
           FROM "${tableName}"
           WHERE "${columnName}" IS NOT NULL
           LIMIT ${limit}`
        );
      }
    }

    if (queries.length === 0) {
      return result;
    }

    try {
      // 使用 UNION ALL 合并所有查询
      const unionQuery = queries.join(' UNION ALL ');
      const queryResult = await this.client.query(unionQuery);

      // 整理结果
      for (const row of queryResult.rows) {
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
