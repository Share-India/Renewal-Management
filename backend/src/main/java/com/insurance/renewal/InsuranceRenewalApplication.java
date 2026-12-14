package com.insurance.renewal;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.boot.CommandLineRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.boot.autoconfigure.r2dbc.R2dbcAutoConfiguration;

@SpringBootApplication(exclude = { R2dbcAutoConfiguration.class })
@org.springframework.scheduling.annotation.EnableScheduling
public class InsuranceRenewalApplication {



	public static void main(String[] args) {
		SpringApplication.run(InsuranceRenewalApplication.class, args);
	}

	@Bean
	public CommandLineRunner fixDatabaseSchema(
			JdbcTemplate jdbcTemplate,
			javax.sql.DataSource dataSource,
			com.insurance.renewal.service.CustomerCodeService customerCodeService) {
		return args -> {
			Logger logger = LoggerFactory.getLogger(InsuranceRenewalApplication.class);
			try {
				logger.info("Checking and updating database schema for assigned_rm column...");
				jdbcTemplate.execute("ALTER TABLE users MODIFY COLUMN assigned_rm TEXT");
				logger.info("Successfully updated assigned_rm column to TEXT.");
			} catch (Exception e) {
				logger.warn("Could not alter assigned_rm column (it may already be TEXT or table may not exist yet): {}", e.getMessage());
			}

			try {
				logger.info("Checking database schema for customer_code columns and indexes...");
				// 1. Ensure customer_code exists on customers table
				try {
					jdbcTemplate.execute("ALTER TABLE customers ADD COLUMN IF NOT EXISTS customer_code VARCHAR(50)");
				} catch (Exception ex) {
					try {
						Integer count = jdbcTemplate.queryForObject(
							"SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'customers' AND COLUMN_NAME = 'customer_code'",
							Integer.class
						);
						if (count == null || count == 0) {
							jdbcTemplate.execute("ALTER TABLE customers ADD COLUMN customer_code VARCHAR(50)");
						}
					} catch (Exception ignored) {}
				}

				try {
					jdbcTemplate.execute("CREATE INDEX idx_customer_customer_code ON customers(customer_code)");
				} catch (Exception ignored) {}

				// 2. Ensure customer_code exists on policies table
				try {
					jdbcTemplate.execute("ALTER TABLE policies ADD COLUMN IF NOT EXISTS customer_code VARCHAR(50)");
				} catch (Exception ex) {
					try {
						Integer count = jdbcTemplate.queryForObject(
							"SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'policies' AND COLUMN_NAME = 'customer_code'",
							Integer.class
						);
						if (count == null || count == 0) {
							jdbcTemplate.execute("ALTER TABLE policies ADD COLUMN customer_code VARCHAR(50)");
						}
					} catch (Exception ignored) {}
				}


				try {
					jdbcTemplate.execute("CREATE INDEX idx_policy_customer_code ON policies(customer_code)");
				} catch (Exception ignored) {}

				// Convert any previous CUST- format codes to SIIBPL
				try {
					jdbcTemplate.execute("UPDATE customers SET customer_code = REPLACE(customer_code, 'CUST-', 'SIIBPL') WHERE customer_code LIKE 'CUST-%'");
					jdbcTemplate.execute("UPDATE policies SET customer_code = REPLACE(customer_code, 'CUST-', 'SIIBPL') WHERE customer_code LIKE 'CUST-%'");
				} catch (Exception ignored) {}

				// 3. Auto-populate customer_code for existing customers if any are missing or non-SIIBPL
				Integer unassignedCustomers = jdbcTemplate.queryForObject(
					"SELECT COUNT(*) FROM customers WHERE customer_code IS NULL OR customer_code = '' OR customer_code NOT LIKE 'SIIBPL%'",
					Integer.class
				);
				if (unassignedCustomers != null && unassignedCustomers > 0) {
					logger.info("Found {} customers without SIIBPL customer_code. Auto-generating codes...", unassignedCustomers);

					Long existingMax = jdbcTemplate.queryForObject(
						"SELECT COALESCE(MAX(CAST(SUBSTRING(customer_code, 7) AS UNSIGNED)), 0) FROM customers WHERE customer_code LIKE 'SIIBPL%'",
						Long.class
					);
					final long baseNumber = (existingMax != null) ? existingMax : 0L;

					if (baseNumber > 0) {
						jdbcTemplate.execute(
							"UPDATE customers c " +
							"JOIN ( " +
							"    SELECT LOWER(TRIM(CONCAT(COALESCE(first_name, ''), ' ', COALESCE(last_name, '')))) as norm_name, " +
							"           MIN(customer_code) as existing_code " +
							"    FROM customers " +
							"    WHERE customer_code IS NOT NULL AND customer_code != '' AND customer_code LIKE 'SIIBPL%' " +
							"    GROUP BY norm_name " +
							") existing ON LOWER(TRIM(CONCAT(COALESCE(c.first_name, ''), ' ', COALESCE(c.last_name, '')))) = existing.norm_name " +
							"SET c.customer_code = existing.existing_code " +
							"WHERE c.customer_code IS NULL OR c.customer_code = '' OR c.customer_code NOT LIKE 'SIIBPL%'"
						);
					}

					jdbcTemplate.execute(
						"UPDATE customers c " +
						"JOIN ( " +
						"    SELECT id, CONCAT('SIIBPL', LPAD(" + baseNumber + " + DENSE_RANK() OVER (ORDER BY LOWER(TRIM(CONCAT(COALESCE(first_name, ''), ' ', COALESCE(last_name, ''))))), 5, '0')) as code " +
						"    FROM customers " +
						"    WHERE customer_code IS NULL OR customer_code = '' OR customer_code NOT LIKE 'SIIBPL%' " +
						") ranked ON c.id = ranked.id " +
						"SET c.customer_code = ranked.code " +
						"WHERE c.customer_code IS NULL OR c.customer_code = '' OR c.customer_code NOT LIKE 'SIIBPL%'"
					);
					logger.info("Successfully assigned customer_code to all customers.");
				}

				// 4. Ensure policies without a valid code (and without master_client) inherit their customer's customer_code
				Integer unassignedPolicies = jdbcTemplate.queryForObject(
					"SELECT COUNT(*) FROM policies WHERE customer_code IS NULL OR customer_code = '' OR customer_code NOT LIKE 'SIIBPL%'",
					Integer.class
				);
				if (unassignedPolicies != null && unassignedPolicies > 0) {
					logger.info("Found {} policies without customer_code. Syncing from customers...", unassignedPolicies);
					jdbcTemplate.execute(
						"UPDATE policies p " +
						"JOIN customers c ON p.customer_id = c.id " +
						"SET p.customer_code = c.customer_code " +
						"WHERE p.customer_code IS NULL OR p.customer_code = '' OR p.customer_code NOT LIKE 'SIIBPL%'"
					);
					logger.info("Successfully synced customer_code to policies.");
				}

				// 5. Ensure gender exists on customers table
				try {
					jdbcTemplate.execute("ALTER TABLE customers ADD COLUMN IF NOT EXISTS gender VARCHAR(20)");
				} catch (Exception ex) {
					try {
						Integer count = jdbcTemplate.queryForObject(
							"SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'customers' AND COLUMN_NAME = 'gender'",
							Integer.class
						);
						if (count == null || count == 0) {
							jdbcTemplate.execute("ALTER TABLE customers ADD COLUMN gender VARCHAR(20)");
						}
					} catch (Exception ignored) {}
				}

				// 6. Ensure new policy columns exist
				String[] policyCols = {
					"posp_name VARCHAR(150)",
					"od_amount DECIMAL(12, 2)",
					"tp_amount DECIMAL(12, 2)",
					"idv DECIMAL(12, 2)",
					"mfg_year VARCHAR(20)",
					"vehicle_type VARCHAR(100)",
					"application_number VARCHAR(100)"
				};
				for (String colDef : policyCols) {
					String colName = colDef.split(" ")[0];
					try {
						jdbcTemplate.execute("ALTER TABLE policies ADD COLUMN IF NOT EXISTS " + colDef);
					} catch (Exception ex) {
						try {
							Integer count = jdbcTemplate.queryForObject(
								"SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'policies' AND COLUMN_NAME = '" + colName + "'",
								Integer.class
							);
							if (count == null || count == 0) {
								jdbcTemplate.execute("ALTER TABLE policies ADD COLUMN " + colDef);
							}
						} catch (Exception ignored) {}
					}
				}
				// 7. Ensure policy_documents table and all columns exist on AWS/production
				try {
					logger.info("Checking and updating database schema for policy_documents table...");
					jdbcTemplate.execute(
						"CREATE TABLE IF NOT EXISTS policy_documents (" +
						"    id BIGINT AUTO_INCREMENT PRIMARY KEY," +
						"    document_type VARCHAR(255) NOT NULL," +
						"    file_name VARCHAR(255) NULL," +
						"    file_path VARCHAR(255) NOT NULL," +
						"    original_filename VARCHAR(255) NOT NULL," +
						"    upload_date DATETIME(6) NULL," +
						"    uploaded_by_role VARCHAR(255) NULL," +
						"    uploaded_by_username VARCHAR(255) NULL," +
						"    uploaded_by_team VARCHAR(255) NULL," +
						"    policy_id BIGINT NOT NULL," +
						"    INDEX idx_doc_policy_id (policy_id)" +
						") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
					);

					String[] docCols = {
						"upload_date DATETIME(6)",
						"uploaded_by_role VARCHAR(255)",
						"uploaded_by_username VARCHAR(255)",
						"uploaded_by_team VARCHAR(255)",
						"file_name VARCHAR(255)"
					};
					for (String colDef : docCols) {
						String colName = colDef.split(" ")[0];
						try {
							jdbcTemplate.execute("ALTER TABLE policy_documents ADD COLUMN IF NOT EXISTS " + colDef);
						} catch (Exception ex) {
							try {
								Integer count = jdbcTemplate.queryForObject(
									"SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'policy_documents' AND COLUMN_NAME = '" + colName + "'",
									Integer.class
								);
								if (count == null || count == 0) {
									jdbcTemplate.execute("ALTER TABLE policy_documents ADD COLUMN " + colDef);
								}
							} catch (Exception ignored) {}
						}
					}

					// Auto-fill any NULL upload_date
					try {
						jdbcTemplate.execute("UPDATE policy_documents SET upload_date = NOW() WHERE upload_date IS NULL");
					} catch (Exception ignored) {}

					// Backfill any missing uploaded_by_team from document_type
					try {
						jdbcTemplate.execute("UPDATE policy_documents SET uploaded_by_team = 'CLAIMS' WHERE (uploaded_by_team IS NULL OR uploaded_by_team = '') AND (document_type LIKE '%claims%' OR document_type LIKE '%CLAIMS%')");
						jdbcTemplate.execute("UPDATE policy_documents SET uploaded_by_team = 'SALES' WHERE (uploaded_by_team IS NULL OR uploaded_by_team = '') AND (document_type LIKE '%sales%' OR document_type LIKE '%SALES%')");
						jdbcTemplate.execute("UPDATE policy_documents SET uploaded_by_team = 'UNDERWRITING' WHERE (uploaded_by_team IS NULL OR uploaded_by_team = '') AND (document_type LIKE '%underwriting%' OR document_type LIKE '%UNDERWRITING%')");
						jdbcTemplate.execute("UPDATE policy_documents SET uploaded_by_team = 'RENEWER' WHERE (uploaded_by_team IS NULL OR uploaded_by_team = '') AND (document_type LIKE '%renewer%' OR document_type LIKE '%RENEWER%')");
					} catch (Exception ignored) {}

					logger.info("Successfully checked and updated policy_documents schema.");
				} catch (Exception ex) {
					logger.warn("Could not check/update policy_documents table: {}", ex.getMessage());
				}

				// 8. Ensure policy_endorsements table exists on local & AWS/production
				try {
					logger.info("Checking database schema for policy_endorsements table...");
					jdbcTemplate.execute(
						"CREATE TABLE IF NOT EXISTS policy_endorsements (" +
						"    id BIGINT AUTO_INCREMENT PRIMARY KEY," +
						"    policy_id BIGINT NOT NULL," +
						"    endorsement_date DATE NOT NULL," +
						"    previous_premium DECIMAL(15, 2) NULL," +
						"    new_premium DECIMAL(15, 2) NOT NULL," +
						"    previous_amount DECIMAL(15, 2) NULL," +
						"    new_amount DECIMAL(15, 2) NOT NULL," +
						"    remarks TEXT NULL," +
						"    created_by VARCHAR(150) NOT NULL," +
						"    created_at DATETIME(6) NOT NULL," +
						"    INDEX idx_endorsement_policy_id (policy_id)," +
						"    INDEX idx_endorsement_date (endorsement_date)" +
						") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
					);
					logger.info("Successfully checked policy_endorsements schema.");
				} catch (Exception ex) {
					logger.warn("Could not check/update policy_endorsements table: {}", ex.getMessage());
				}

				// 9. Ensure users.email, policies team routing milestone dates, and automated_email_logs table exist
				try {
					logger.info("Checking database schema for user email and automated pending-action email logs...");
					try {
						jdbcTemplate.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS email VARCHAR(255)");
					} catch (Exception ex) {
						try {
							Integer count = jdbcTemplate.queryForObject(
								"SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'email'",
								Integer.class
							);
							if (count == null || count == 0) {
								jdbcTemplate.execute("ALTER TABLE users ADD COLUMN email VARCHAR(255)");
							}
						} catch (Exception ignored) {}
					}

					String[] routingDateCols = {
						"claims_routed_at DATE",
						"sales_routed_at DATE",
						"underwriting_routed_at DATE"
					};
					for (String colDef : routingDateCols) {
						String colName = colDef.split(" ")[0];
						try {
							jdbcTemplate.execute("ALTER TABLE policies ADD COLUMN IF NOT EXISTS " + colDef);
						} catch (Exception ex) {
							try {
								Integer count = jdbcTemplate.queryForObject(
									"SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'policies' AND COLUMN_NAME = '" + colName + "'",
									Integer.class
								);
								if (count == null || count == 0) {
									jdbcTemplate.execute("ALTER TABLE policies ADD COLUMN " + colDef);
								}
							} catch (Exception ignored) {}
						}
					}

					jdbcTemplate.execute(
						"CREATE TABLE IF NOT EXISTS automated_email_logs (" +
						"    id BIGINT AUTO_INCREMENT PRIMARY KEY," +
						"    policy_id BIGINT NOT NULL," +
						"    policy_number VARCHAR(150) NULL," +
						"    stage_code VARCHAR(80) NOT NULL," +
						"    cycle_key VARCHAR(64) NOT NULL," +
						"    recipient_email VARCHAR(255) NOT NULL," +
						"    recipient_role VARCHAR(80) NULL," +
						"    subject VARCHAR(300) NULL," +
						"    status VARCHAR(30) NOT NULL," +
						"    error_message TEXT NULL," +
						"    sent_at DATETIME(6) NOT NULL," +
						"    INDEX idx_auto_email_dedup (policy_id, stage_code, cycle_key, recipient_email)," +
						"    INDEX idx_auto_email_sent_at (sent_at)" +
						") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
					);
					logger.info("Successfully checked users.email, routing date columns, and automated_email_logs schema.");
				} catch (Exception ex) {
					logger.warn("Could not check/update automated email schema: {}", ex.getMessage());
				}

				// 10. Ensure client_accounts table exists for the external Client Portal (client.shareindiainsurance.com)
				try {
					logger.info("Checking database schema for client_accounts table...");
					jdbcTemplate.execute(
						"CREATE TABLE IF NOT EXISTS client_accounts (" +
						"    id BIGINT AUTO_INCREMENT PRIMARY KEY," +
						"    login_id VARCHAR(100) NOT NULL," +
						"    password VARCHAR(255) NOT NULL," +
						"    customer_code VARCHAR(50) NOT NULL," +
						"    client_name VARCHAR(255) NOT NULL," +
						"    email VARCHAR(255) NULL," +
						"    phone VARCHAR(50) NULL," +
						"    active TINYINT(1) NOT NULL DEFAULT 1," +
						"    created_by VARCHAR(100) NULL," +
						"    created_at DATETIME(6) NOT NULL," +
						"    last_login_at DATETIME(6) NULL," +
						"    UNIQUE KEY uq_client_login_id (login_id)," +
						"    INDEX idx_client_customer_code (customer_code)" +
						") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
					);
					logger.info("Successfully checked client_accounts schema.");
				} catch (Exception ex) {
					logger.warn("Could not check/update client_accounts table: {}", ex.getMessage());
				}

				// 11. Ensure hidden master_client column & index exist on policies and sync master_client customer codes
				try {
					logger.info("Checking database schema for hidden master_client column on policies...");
					try {
						jdbcTemplate.execute("ALTER TABLE policies ADD COLUMN IF NOT EXISTS master_client VARCHAR(255) NULL");
					} catch (Exception ex) {
						try {
							Integer count = jdbcTemplate.queryForObject(
								"SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'policies' AND COLUMN_NAME = 'master_client'",
								Integer.class
							);
							if (count == null || count == 0) {
								jdbcTemplate.execute("ALTER TABLE policies ADD COLUMN master_client VARCHAR(255) NULL");
							}
						} catch (Exception ignored) {}
					}
					try {
						jdbcTemplate.execute("CREATE INDEX idx_policy_master_client ON policies(master_client)");
					} catch (Exception ignored) {}

					customerCodeService.syncMasterClientCustomerCodes();
					logger.info("Successfully checked policies.master_client schema and master_client code grouping.");
				} catch (Exception ex) {
					logger.warn("Could not check/update master_client schema: {}", ex.getMessage());
				}

				// 12. Run one-time tracked SQL data migrations (works identically on local & AWS Docker despite spring.sql.init.mode=never)
				try {
					jdbcTemplate.execute(
						"CREATE TABLE IF NOT EXISTS schema_migrations (" +
						"    migration_key VARCHAR(120) NOT NULL PRIMARY KEY," +
						"    applied_at DATETIME(6) NOT NULL" +
						") ENGINE=InnoDB"
					);

					final String gmMigrationKey = "gold_medal_master_client_v1";
					Integer alreadyApplied = jdbcTemplate.queryForObject(
						"SELECT COUNT(*) FROM schema_migrations WHERE migration_key = ?",
						Integer.class,
						gmMigrationKey
					);
					if (alreadyApplied == null || alreadyApplied == 0) {
						org.springframework.core.io.ClassPathResource sqlRes =
							new org.springframework.core.io.ClassPathResource("gold_medal_master_client_migration.sql");
						if (sqlRes.exists()) {
							logger.info("Applying one-time SQL migration '{}' from gold_medal_master_client_migration.sql...", gmMigrationKey);
							try (java.sql.Connection conn = dataSource.getConnection()) {
								org.springframework.jdbc.datasource.init.ScriptUtils.executeSqlScript(
									conn,
									new org.springframework.core.io.support.EncodedResource(sqlRes, java.nio.charset.StandardCharsets.UTF_8)
								);
							}
							jdbcTemplate.update(
								"INSERT INTO schema_migrations (migration_key, applied_at) VALUES (?, NOW())",
								gmMigrationKey
							);
							Integer gmCount = jdbcTemplate.queryForObject(
								"SELECT COUNT(*) FROM policies WHERE master_client = 'Gold Medal'",
								Integer.class
							);
							String gmCode = jdbcTemplate.queryForObject(
								"SELECT MIN(customer_code) FROM policies WHERE master_client = 'Gold Medal'",
								String.class
							);
							logger.info("Successfully applied migration '{}': {} Gold Medal policies unified under customer_code={}.",
								gmMigrationKey, gmCount, gmCode);
						} else {
							logger.warn("Migration SQL file gold_medal_master_client_migration.sql not found on classpath.");
						}
					} else {
						logger.info("SQL migration '{}' already applied; skipping.", gmMigrationKey);
					}
				} catch (Exception ex) {
					logger.error("Error applying one-time Gold Medal SQL migration: {}", ex.getMessage(), ex);
				}
			} catch (Exception e) {
				logger.error("Error during customer_code schema update/migration: {}", e.getMessage(), e);
			}
		};
	}
}

