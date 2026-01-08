import { BaseConnector } from './BaseConnector.js';
import { DatabaseConfig, ColumnInfo } from '../types/index.js';

// 使用 any 类型来处理 oceanbase 连接，因为它的 API 与 mysql2 兼容
type OceanBaseConnection = any;

// OceanBase Oracle 模式连接器
export class OceanBaseOracleConnector extends BaseConnector {
  private connection: OceanBaseConnection | null = null;

  constructor(config: DatabaseConfig) {
    super(config);
  }

  async connect(): Promise<void> {
    try {
      // 动态导入 oceanbase 包
      // oceanbase 包的 API 与 mysql2 兼容，需要使用 promise 版本
      const oceanbase = await import('oceanbase/promise');
      
      this.connection = await oceanbase.createConnection({
        host: this.config.host,
        port: this.config.port,
        user: this.config.user || 'root',
        password: this.config.password || '',
        mode: 'oracle', // OceanBase Oracle 模式
      });
    } catch (error) {
      throw new Error(
        'Failed to connect to OceanBase. Please ensure:\n' +
        '1. oceanbase package is installed: npm install oceanbase\n' +
        '2. OceanBase server is running and accessible\n' +
        'Original error: ' + (error as Error).message
      );
    }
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

    // Oracle 模式下获取所有用户 schemas
    const [rows] = await this.connection.query(
      `SELECT username FROM all_users WHERE username NOT IN (
        'SYS', 'SYSTEM', 'OUTLN', 'DIP', 'ORACLE_OCM', 
        'XDB', 'DBSNMP', 'APPQOSSYS', 'WMSYS', 'EXFSYS',
        'CTXSYS', 'MDSYS', 'OLAPSYS', 'FLOWS_FILES', 'APEX_PUBLIC_USER',
        'XS$NULL', 'LBACSYS', 'DVSYS', 'DVF', 'AUDSYS', 'GSMADMIN_INTERNAL'
      ) ORDER BY username`
    );
    
    return (rows as any[]).map(row => row.USERNAME || row.username);
  }

  async getTables(schema: string): Promise<string[]> {
    if (!this.connection) {
      throw new Error('Not connected to database');
    }

    // Oracle 模式下从指定 schema 获取表列表
    const [rows] = await this.connection.query(
      `SELECT table_name FROM all_tables WHERE owner = ? ORDER BY table_name`,
      [schema.toUpperCase()]
    );
    
    return (rows as any[]).map(row => row.TABLE_NAME || row.table_name);
  }

  async getColumns(schema: string, table: string): Promise<ColumnInfo[]> {
    if (!this.connection) {
      throw new Error('Not connected to database');
    }

    const schemaUpper = schema.toUpperCase();
    const tableUpper = table.toUpperCase();

    // 查询列信息
    const [columnRows] = await this.connection.query(
      `SELECT 
        c.column_name,
        c.data_type,
        c.data_length,
        c.data_precision,
        c.data_scale,
        c.nullable,
        c.data_default,
        com.comments
      FROM all_tab_columns c
      LEFT JOIN all_col_comments com 
        ON c.owner = com.owner 
        AND c.table_name = com.table_name 
        AND c.column_name = com.column_name
      WHERE c.owner = ? AND c.table_name = ?
      ORDER BY c.column_id`,
      [schemaUpper, tableUpper]
    );

    // 查询主键信息
    const [pkRows] = await this.connection.query(
      `SELECT cc.column_name
      FROM all_constraints c
      JOIN all_cons_columns cc 
        ON c.owner = cc.owner 
        AND c.constraint_name = cc.constraint_name
      WHERE c.owner = ? 
        AND c.table_name = ? 
        AND c.constraint_type = 'P'`,
      [schemaUpper, tableUpper]
    );

    const primaryKeys = new Set(
      (pkRows as any[]).map(row => row.COLUMN_NAME || row.column_name)
    );

    return (columnRows as any[]).map(row => {
      const columnName = row.COLUMN_NAME || row.column_name;
      const dataType = row.DATA_TYPE || row.data_type;
      const dataLength = row.DATA_LENGTH || row.data_length;
      const dataPrecision = row.DATA_PRECISION || row.data_precision;
      const dataScale = row.DATA_SCALE || row.data_scale;
      
      // 构造完整的类型字符串
      let fullType = dataType;
      if (dataPrecision && dataScale !== null && dataScale !== undefined) {
        fullType = `${dataType}(${dataPrecision},${dataScale})`;
      } else if (dataPrecision) {
        fullType = `${dataType}(${dataPrecision})`;
      } else if (dataLength && !['DATE', 'TIMESTAMP', 'CLOB', 'BLOB', 'NCLOB'].includes(dataType)) {
        fullType = `${dataType}(${dataLength})`;
      }

      return {
        name: columnName,
        type: fullType,
        isPrimaryKey: primaryKeys.has(columnName),
        nullable: (row.NULLABLE || row.nullable) === 'Y',
        defaultValue: row.DATA_DEFAULT || row.data_default || undefined,
        description: row.COMMENTS || row.comments || undefined,
        examples: [],
      };
    });
  }

  async getSampleData(schema: string, table: string, columnName: string, limit: number = 3): Promise<string[]> {
    if (!this.connection) {
      throw new Error('Not connected to database');
    }

    try {
      // Oracle 使用 ROWNUM 进行限制
      const [rows] = await this.connection.query(
        `SELECT DISTINCT "${columnName}" 
        FROM "${schema.toUpperCase()}"."${table.toUpperCase()}" 
        WHERE "${columnName}" IS NOT NULL 
        AND ROWNUM <= ?`,
        [limit]
      );

      return (rows as any[])
        .map(row => {
          const value = row[columnName] || row[columnName.toUpperCase()];
          return value != null ? String(value) : null;
        })
        .filter((val): val is string => val !== null && val !== 'null' && val !== '');
    } catch (error) {
      console.warn(`Failed to get sample data for ${schema}.${table}.${columnName}:`, error);
      return [];
    }
  }

  /**
   * 批量获取所有表的列信息（优化性能）
   */
  async getColumnsForAllTables(schema: string, tables: string[]): Promise<Map<string, ColumnInfo[]>> {
    if (!this.connection) {
      throw new Error('Not connected to database');
    }

    if (tables.length === 0) {
      return new Map();
    }

    const schemaUpper = schema.toUpperCase();
    const tablesUpper = tables.map(t => t.toUpperCase());

    // 构建 IN 子句占位符
    const placeholders = tablesUpper.map(() => '?').join(',');

    // 一次性查询所有表的列信息
    const [columnRows] = await this.connection.query(
      `SELECT 
        c.table_name,
        c.column_name,
        c.data_type,
        c.data_length,
        c.data_precision,
        c.data_scale,
        c.nullable,
        c.data_default,
        c.column_id,
        com.comments
      FROM all_tab_columns c
      LEFT JOIN all_col_comments com 
        ON c.owner = com.owner 
        AND c.table_name = com.table_name 
        AND c.column_name = com.column_name
      WHERE c.owner = ? AND c.table_name IN (${placeholders})
      ORDER BY c.table_name, c.column_id`,
      [schemaUpper, ...tablesUpper]
    );

    // 一次性查询所有表的主键信息
    const [pkRows] = await this.connection.query(
      `SELECT c.table_name, cc.column_name
      FROM all_constraints c
      JOIN all_cons_columns cc 
        ON c.owner = cc.owner 
        AND c.constraint_name = cc.constraint_name
      WHERE c.owner = ? 
        AND c.table_name IN (${placeholders})
        AND c.constraint_type = 'P'`,
      [schemaUpper, ...tablesUpper]
    );

    // 构建主键映射: table -> Set<column_name>
    const primaryKeysByTable = new Map<string, Set<string>>();
    for (const row of pkRows as any[]) {
      const tableName = row.TABLE_NAME || row.table_name;
      const columnName = row.COLUMN_NAME || row.column_name;
      
      if (!primaryKeysByTable.has(tableName)) {
        primaryKeysByTable.set(tableName, new Set());
      }
      primaryKeysByTable.get(tableName)!.add(columnName);
    }

    // 按表名分组列信息
    const columnsByTable = new Map<string, ColumnInfo[]>();
    
    for (const row of columnRows as any[]) {
      const tableName = row.TABLE_NAME || row.table_name;
      const columnName = row.COLUMN_NAME || row.column_name;
      const dataType = row.DATA_TYPE || row.data_type;
      const dataLength = row.DATA_LENGTH || row.data_length;
      const dataPrecision = row.DATA_PRECISION || row.data_precision;
      const dataScale = row.DATA_SCALE || row.data_scale;
      
      // 构造完整的类型字符串
      let fullType = dataType;
      if (dataPrecision && dataScale !== null && dataScale !== undefined) {
        fullType = `${dataType}(${dataPrecision},${dataScale})`;
      } else if (dataPrecision) {
        fullType = `${dataType}(${dataPrecision})`;
      } else if (dataLength && !['DATE', 'TIMESTAMP', 'CLOB', 'BLOB', 'NCLOB'].includes(dataType)) {
        fullType = `${dataType}(${dataLength})`;
      }

      const primaryKeys = primaryKeysByTable.get(tableName) || new Set();
      
      const columnInfo: ColumnInfo = {
        name: columnName,
        type: fullType,
        isPrimaryKey: primaryKeys.has(columnName),
        nullable: (row.NULLABLE || row.nullable) === 'Y',
        defaultValue: row.DATA_DEFAULT || row.data_default || undefined,
        description: row.COMMENTS || row.comments || undefined,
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
   * 重写二进制类型判断，适配 Oracle 类型
   */
  protected isBinaryType(typeUpper: string): boolean {
    const binaryTypes = [
      'BLOB', 'RAW', 'LONG RAW', 'BFILE'
    ];
    return binaryTypes.some(type => typeUpper.includes(type));
  }

  /**
   * 重写文本类型判断，适配 Oracle 类型
   */
  protected isTextType(typeUpper: string): boolean {
    const textTypes = [
      'CLOB', 'NCLOB', 'LONG'
    ];
    return textTypes.some(type => typeUpper.includes(type));
  }
}
