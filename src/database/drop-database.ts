import dataSource from '../config/database/postgres.config';

/**
 * Script to drop all data from the database
 * WARNING: This will delete all tables and data!
 */
async function dropDatabase() {
  try {
    console.log('🔄 Initializing database connection...');
    await dataSource.initialize();

    console.log('⚠️  WARNING: Dropping all database schema and data...');
    await dataSource.dropDatabase();

    console.log(
      '✅ Database schema and all data have been dropped successfully!',
    );
    console.log('💡 Run synchronize or migrations to recreate the schema.');

    await dataSource.destroy();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error dropping database:', error);
    process.exit(1);
  }
}

// Execute the drop database function
dropDatabase();
