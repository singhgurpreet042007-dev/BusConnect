import readline from 'readline';
import {
  findOperatorById,
  findOperatorByCode,
  findUserByEmail,
  createStaff,
} from '../repositories/user.repository';
import { hashPassword } from '../utils/password.util';
import { validateStaffProvision } from '../validators/auth.validator';
import { closePool } from '../config/database';

function askQuestion(rl: readline.Interface, query: string): Promise<string> {
  return new Promise((resolve) => rl.question(query, resolve));
}

function parseCliArgs(): Record<string, string> {
  const args = process.argv.slice(2);
  const parsed: Record<string, string> = {};

  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith('--')) {
      const key = args[i].replace(/^--/, '');
      const next = args[i + 1];
      if (next && !next.startsWith('--')) {
        parsed[key] = next;
        i++;
      } else {
        parsed[key] = 'true';
      }
    }
  }

  return parsed;
}

async function main() {
  console.log('===============================================================');
  console.log('  BusConnect – Secure Staff Account Provisioning CLI');
  console.log('  Creates Drivers and Conductors linked to an Approved Operator');
  console.log('===============================================================\n');

  const cliArgs = parseCliArgs();
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  try {
    const operatorInput =
      cliArgs.operator ||
      (await askQuestion(rl, 'Enter Operator ID or Operator Code: '));

    let operator = null;
    const numericId = parseInt(operatorInput, 10);
    if (!isNaN(numericId)) {
      operator = await findOperatorById(numericId);
    }
    if (!operator) {
      operator = await findOperatorByCode(operatorInput);
    }

    if (!operator) {
      console.error(`\n❌ Error: Operator "${operatorInput}" not found in database.`);
      process.exit(1);
    }

    if (operator.status !== 'approved') {
      console.error(
        `\n❌ Error: Operator "${operator.name}" has status "${operator.status}".`
      );
      console.error('   Staff can only be provisioned for approved operators.');
      process.exit(1);
    }

    console.log(`\nVerified Operator: ${operator.name} (ID: ${operator.id}, Code: ${operator.operator_code})`);

    const name = cliArgs.name || (await askQuestion(rl, 'Staff Full Name: '));
    const email = cliArgs.email || (await askQuestion(rl, 'Staff Email: '));
    const phone = cliArgs.phone || (await askQuestion(rl, 'Staff Phone Number: '));
    const titleInput =
      cliArgs.title ||
      (await askQuestion(rl, "Staff Title ('driver' or 'conductor'): "));
    const staffTitle = titleInput.trim().toLowerCase() as 'driver' | 'conductor';

    const password =
      cliArgs.password ||
      (await askQuestion(rl, 'Staff Initial Password (min 8 characters): '));

    // Validate inputs
    const validation = validateStaffProvision({
      operator_id: operator.id,
      name,
      email,
      phone,
      password,
      staff_title: staffTitle,
    });

    if (!validation.isValid) {
      console.error('\n❌ Validation Error(s):');
      validation.errors.forEach((e) => console.error(`   - ${e}`));
      process.exit(1);
    }

    // Check for existing user
    const existing = await findUserByEmail(email);
    if (existing) {
      console.error(`\n❌ Error: An account with email "${email}" already exists.`);
      process.exit(1);
    }

    console.log('\nHashing password securely with bcrypt...');
    const passwordHash = await hashPassword(password);

    console.log('Inserting staff record into database...');
    const staffId = await createStaff({
      operator_id: operator.id,
      name,
      email,
      phone,
      password_hash: passwordHash,
      staff_title: staffTitle,
    });

    console.log('\n===============================================================');
    console.log('  ✅ Staff Account Successfully Created!');
    console.log('===============================================================');
    console.log(`  Staff User ID : ${staffId}`);
    console.log(`  Name          : ${name}`);
    console.log(`  Email         : ${email}`);
    console.log(`  Role          : staff`);
    console.log(`  Staff Title   : ${staffTitle}`);
    console.log(`  Operator      : ${operator.name} (ID: ${operator.id})`);
    console.log('===============================================================');
    console.log('The staff member can now log in via POST /api/auth/staff/login\n');
  } catch (error: any) {
    console.error('\n❌ Unexpected error during staff provisioning:', error.message);
    process.exit(1);
  } finally {
    rl.close();
    await closePool();
  }
}

main();
