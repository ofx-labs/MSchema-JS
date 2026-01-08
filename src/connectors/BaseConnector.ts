import { DatabaseConfig, DatabaseInfo, TableInfo, ColumnInfo } from '../types/index.js';

// 抽象基类，定义所有数据库连接器必须实现的方法
export abstract class BaseConnector {
  protected config: DatabaseConfig;

  constructor(config: DatabaseConfig) {
    this.config = config;
  }

  // 连接数据库
  abstract connect(): Promise<void>;

  // 断开连接
  abstract disconnect(): Promise<void>;

  // 获取所有数据库
  abstract getDatabases(): Promise<string[]>;

  // 获取指定数据库的所有表
  abstract getTables(database: string): Promise<string[]>;

  // 获取表的列信息
  abstract getColumns(database: string, table: string): Promise<ColumnInfo[]>;

  // 获取示例数据
  abstract getSampleData(database: string, table: string, columnName: string, limit?: number): Promise<string[]>;

  /**
   * 批量获取所有表的列信息（可选优化方法）
   * 子类可以覆盖此方法以提供更高效的批量查询实现
   * @param database 数据库名
   * @param tables 表名列表
   * @returns 按表名分组的列信息 Map
   */
  async getColumnsForAllTables(database: string, tables: string[]): Promise<Map<string, ColumnInfo[]>> {
    // 默认实现：并行调用单表查询
    const results = await Promise.all(
      tables.map(async (tableName) => {
        const columns = await this.getColumns(database, tableName);
        return { tableName, columns };
      })
    );

    const columnsByTable = new Map<string, ColumnInfo[]>();
    for (const { tableName, columns } of results) {
      columnsByTable.set(tableName, columns);
    }
    return columnsByTable;
  }

  /**
   * 批量获取多个表的所有列的示例数据（可选优化方法）
   * 子类可以覆盖此方法以提供更高效的批量查询实现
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
    // 默认实现：并行调用单列查询
    const result = new Map<string, Map<string, string[]>>();

    await Promise.all(
      Array.from(tableColumns.entries()).map(async ([tableName, columns]) => {
        const tableMap = new Map<string, string[]>();
        result.set(tableName, tableMap);

        await Promise.all(
          columns.map(async (columnName) => {
            try {
              const examples = await this.getSampleData(database, tableName, columnName, limit);
              tableMap.set(columnName, examples);
            } catch (error) {
              tableMap.set(columnName, []);
            }
          })
        );
      })
    );

    return result;
  }

  // 构建完整的数据库信息（批量并行获取，优化性能）
  async getDatabaseInfo(databaseName: string): Promise<DatabaseInfo> {
    const tables = await this.getTables(databaseName);
    
    // 批量获取所有表的列信息
    const columnsByTable = await this.getColumnsForAllTables(databaseName, tables);
    
    // 准备批量获取示例数据的参数
    const tableColumns = new Map<string, string[]>();
    for (const [tableName, columns] of columnsByTable.entries()) {
      // 根据配置过滤需要获取sample data的列
      const filteredColumns = this.filterColumnsForSampleData(columns);
      tableColumns.set(tableName, filteredColumns.map(col => col.name));
    }
    
    // 使用配置的limit，默认为3
    const limit = this.config.sampleData?.limit ?? 3;
    
    // 批量获取所有示例数据
    const sampleDataByTable = await this.getSampleDataBatch(databaseName, tableColumns, limit);
    
    // 组装最终结果
    const tableInfos: TableInfo[] = tables.map((tableName) => {
      const columns = columnsByTable.get(tableName) || [];
      const sampleData = sampleDataByTable.get(tableName) || new Map();
      
      // 填充示例数据
      for (const column of columns) {
        column.examples = sampleData.get(column.name) || [];
      }

      return {
        name: tableName,
        columns,
      };
    });

    return {
      id: `${this.config.type}_${databaseName}`,
      name: databaseName,
      tables: tableInfos,
      schema: databaseName,
    };
  }

  /**
   * 根据配置过滤需要获取sample data的列
   * @param columns 所有列信息
   * @returns 过滤后的列信息
   */
  protected filterColumnsForSampleData(columns: ColumnInfo[]): ColumnInfo[] {
    const excludeBinary = this.config.sampleData?.excludeBinaryData ?? true;
    const excludeText = this.config.sampleData?.excludeTextData ?? false;

    return columns.filter(column => {
      const typeUpper = column.type.toUpperCase();
      
      // 是否为二进制类型
      const isBinary = this.isBinaryType(typeUpper);
      if (excludeBinary && isBinary) {
        return false;
      }

      // 是否为文本类型
      const isText = this.isTextType(typeUpper);
      if (excludeText && isText) {
        return false;
      }

      return true;
    });
  }

  /**
   * 判断是否为二进制类型
   */
  protected isBinaryType(typeUpper: string): boolean {
    const binaryTypes = [
      'BINARY', 'VARBINARY', 'BLOB', 'TINYBLOB', 'MEDIUMBLOB', 'LONGBLOB',
      'BYTEA', 'RAW', 'LONG RAW'
    ];
    return binaryTypes.some(type => typeUpper.includes(type));
  }

  /**
   * 判断是否为文本类型
   */
  protected isTextType(typeUpper: string): boolean {
    const textTypes = [
      'TEXT', 'TINYTEXT', 'MEDIUMTEXT', 'LONGTEXT',
      'CLOB', 'NCLOB'
    ];
    return textTypes.some(type => typeUpper.includes(type));
  }
}
