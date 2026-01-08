import { DatabaseConfig } from './types/index.js';
import { BaseConnector } from './connectors/BaseConnector.js';
import { ConnectorFactory } from './connectors/ConnectorFactory.js';
import { Database } from './models/Database.js';

export class MSchema {
  private config: DatabaseConfig;
  private connector: BaseConnector;
  private databases: Map<string, Database>;
  private isConnected: boolean;

  constructor(config: DatabaseConfig) {
    this.config = config;
    this.connector = ConnectorFactory.createConnector(config);
    this.databases = new Map();
    this.isConnected = false;
  }

  /**
   * 连接到数据库
   */
  async connect(): Promise<void> {
    await this.connector.connect();
    this.isConnected = true;
  }

  /**
   * 断开数据库连接
   */
  async disconnect(): Promise<void> {
    await this.connector.disconnect();
    this.isConnected = false;
    this.databases.clear();
  }

  /**
   * 获取所有数据库名称
   */
  async getDatabaseNames(): Promise<string[]> {
    this.ensureConnected();
    return await this.connector.getDatabases();
  }

  /**
   * 获取指定数据库的完整信息
   * @param databaseName 数据库名称
   */
  async getDatabase(databaseName: string): Promise<Database> {
    this.ensureConnected();

    // 如果已经缓存，直接返回
    if (this.databases.has(databaseName)) {
      return this.databases.get(databaseName)!;
    }

    // 获取数据库信息
    const databaseInfo = await this.connector.getDatabaseInfo(databaseName);
    const database = new Database(databaseInfo);
    
    // 缓存
    this.databases.set(databaseName, database);
    
    return database;
  }

  /**
   * 清除缓存，重新获取数据库信息
   */
  clearCache(): void {
    this.databases.clear();
  }

  /**
   * 获取指定数据库的特定表信息
   */
  async getTable(databaseName: string, tableName: string) {
    const database = await this.getDatabase(databaseName);
    return database.getTable(tableName);
  }

  private ensureConnected(): void {
    if (!this.isConnected) {
      throw new Error('Not connected to database. Call connect() first.');
    }
  }

  /**
   * 获取配置信息
   */
  getConfig(): DatabaseConfig {
    return { ...this.config };
  }
}
