import { BaseConnector } from './BaseConnector.js';
import { MySQLConnector } from './MySQLConnector.js';
import { PostgreSQLConnector } from './PostgreSQLConnector.js';
import { SQLiteConnector } from './SQLiteConnector.js';
import { OceanBaseOracleConnector } from './OceanBaseOracleConnector.js';
import { DatabaseConfig } from '../types/index.js';

export class ConnectorFactory {
  static createConnector(config: DatabaseConfig): BaseConnector {
    switch (config.type) {
      case 'mysql':
        return new MySQLConnector(config);
      case 'postgresql':
        return new PostgreSQLConnector(config);
      case 'sqlite':
        return new SQLiteConnector(config);
      case 'oceanbase-oracle':
        return new OceanBaseOracleConnector(config);
      default:
        throw new Error(`Unsupported database type: ${config.type}`);
    }
  }
}
