// Sample data 配置类型
export interface SampleDataConfig {
  limit?: number; // 控制sample data的大小，默认为3
  excludeBinaryData?: boolean; // 是否去除二进制数据，默认true
  excludeTextData?: boolean; // 是否去除文本类型数据，默认false
}

// 数据库配置类型
export interface DatabaseConfig {
  host: string;
  port: number;
  type: DatabaseType;
  user?: string;
  password?: string;
  database?: string;
  sampleData?: SampleDataConfig; // Sample data 配置
}

// 支持的数据库类型
export type DatabaseType = 'mysql' | 'postgresql' | 'sqlite' | 'mongodb' | 'oceanbase-oracle';

// 列信息接口
export interface ColumnInfo {
  name: string;
  type: string;
  isPrimaryKey: boolean;
  description?: string;
  examples?: string[];
  nullable?: boolean;
  defaultValue?: string;
}

// 表信息接口
export interface TableInfo {
  name: string;
  columns: ColumnInfo[];
  description?: string;
}

// 数据库信息接口
export interface DatabaseInfo {
  id: string;
  name: string;
  tables: TableInfo[];
  schema?: string;
}
