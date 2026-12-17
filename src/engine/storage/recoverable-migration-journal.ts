const JOURNAL_ROOT = 'amandoka-magicka.migration-journal';
const JOURNAL_FORMAT = 'amandoka-magicka.migration-journal';
const JOURNAL_SCHEMA_VERSION = 1;
const MAX_OPERATIONS = 256;
const MAX_MIGRATION_ID_LENGTH = 120;
const MAX_TRANSACTION_ID_LENGTH = 120;

export interface MigrationStorage {
  readonly length: number;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key(index: number): string | null;
}

export interface MigrationChange {
  /** Existing account-scoped aggregate key. The journal key itself cannot be migrated. */
  key: string;
  /** Exact original bytes, or null when the key did not exist. */
  beforeRaw: string | null;
  /** Exact proposed bytes, or null when the migration removes a key. */
  afterRaw: string | null;
}

export interface MigrationPlan {
  accountScope: string;
  transactionId: string;
  migrationId: string;
  changes: readonly MigrationChange[];
}

export type MigrationJournalStatus = 'prepared' | 'applying' | 'rolling-back' | 'committed' | 'rolled-back' | 'recovery-required';

export interface MigrationJournalOperation extends MigrationChange {
  status: 'pending' | 'applied' | 'restored';
}

export interface MigrationJournalV1 {
  format: typeof JOURNAL_FORMAT;
  schemaVersion: typeof JOURNAL_SCHEMA_VERSION;
  accountScope: string;
  transactionId: string;
  migrationId: string;
  status: MigrationJournalStatus;
  createdAt: string;
  updatedAt: string;
  operations: MigrationJournalOperation[];
  lastDiagnostic?: MigrationDiagnostic;
}

export interface MigrationDiagnostic {
  code: string;
  message: string;
  remedy: string;
  key?: string;
}

export interface MigrationJournalInspection {
  status: 'available' | 'unavailable';
  journals: readonly MigrationJournalV1[];
  diagnostics: readonly MigrationDiagnostic[];
}

export type MigrationBeginResult =
  | { status: 'prepared'; journal: MigrationJournalV1 }
  | { status: 'already-committed'; journal: MigrationJournalV1 }
  | { status: 'rejected'; diagnostics: readonly MigrationDiagnostic[] }
  | { status: 'storage-failed'; diagnostics: readonly MigrationDiagnostic[] };

export type MigrationStepResult =
  | { status: 'applied'; journal: MigrationJournalV1 }
  | { status: 'committed'; journal: MigrationJournalV1 }
  | { status: 'rolled-back'; journal: MigrationJournalV1 }
  | { status: 'conflict'; diagnostics: readonly MigrationDiagnostic[]; journal?: MigrationJournalV1 }
  | { status: 'storage-failed'; diagnostics: readonly MigrationDiagnostic[]; journal?: MigrationJournalV1 }
  | { status: 'invalid'; diagnostics: readonly MigrationDiagnostic[]; journal?: MigrationJournalV1 }
  | { status: 'missing'; diagnostics: readonly MigrationDiagnostic[]; journal?: MigrationJournalV1 };

type MigrationLoadFailure = { status: 'invalid' | 'missing' | 'storage-failed'; diagnostics: readonly MigrationDiagnostic[] };
type MigrationConflictStepResult =
  | { status: 'conflict'; diagnostics: readonly MigrationDiagnostic[]; journal?: MigrationJournalV1 }
  | { status: 'storage-failed'; diagnostics: readonly MigrationDiagnostic[]; journal?: MigrationJournalV1 };
type MigrationTerminalStepResult =
  | { status: 'committed'; journal: MigrationJournalV1 }
  | { status: 'rolled-back'; journal: MigrationJournalV1 }
  | { status: 'storage-failed'; diagnostics: readonly MigrationDiagnostic[]; journal?: MigrationJournalV1 };

export type MigrationRunResult =
  | { status: 'committed' | 'already-committed' | 'rolled-back'; journal: MigrationJournalV1 }
  | { status: 'rejected' | 'recovery-required' | 'storage-failed'; diagnostics: readonly MigrationDiagnostic[]; journal?: MigrationJournalV1 };

export type MigrationRecoveryAction = 'resume' | 'rollback';

/**
 * Write-ahead journal for explicit, account-scoped multi-key migrations.
 * Each journal retains the exact original bytes as a recoverable backup.
 */
export class RecoverableMigrationJournal {
  constructor(private readonly storage: MigrationStorage) {}

  preview(plan: MigrationPlan): readonly MigrationDiagnostic[] {
    const diagnostics = validatePlan(plan);
    if (diagnostics.length) return diagnostics;

    const inspection = this.inspect(plan.accountScope);
    diagnostics.push(...inspection.diagnostics);
    if (inspection.status === 'unavailable') return diagnostics;
    const existing = inspection.journals.find((item) => item.transactionId === plan.transactionId);
    if (existing) {
      if (!samePlan(existing, plan)) diagnostics.push(diag('migration.transaction-id-conflict',
        'O identificador desta migração já foi usado com outro conjunto de alterações.',
        'Gere um identificador novo; não reutilize um journal para outro plano.'));
      return diagnostics;
    }
    if (inspection.journals.some(isIncomplete)) diagnostics.push(diag('migration.operation-incomplete',
      'Há uma operação anterior incompleta para esta conta.',
      'Retome ou reverta a operação registrada antes de iniciar outra migração.'));

    for (const change of plan.changes) {
      let current: string | null;
      try { current = this.storage.getItem(change.key); }
      catch {
        diagnostics.push(diag('migration.storage-unavailable', 'Uma chave da migração não pôde ser lida.',
          'Restaure o acesso ao armazenamento local e gere uma nova prévia.', change.key));
        continue;
      }
      if (current !== change.beforeRaw) diagnostics.push(diag('migration.source-changed',
        'Os dados mudaram desde a captura da origem; a prévia está desatualizada.',
        'Atualize os dados e gere uma nova prévia antes de aplicar.', change.key));
    }
    return diagnostics;
  }

  /** Persists the write-ahead journal and backups before any target key is modified. */
  begin(plan: MigrationPlan): MigrationBeginResult {
    const identityDiagnostics = validatePlanIdentity(plan);
    if (identityDiagnostics.length) return { status: 'rejected', diagnostics: identityDiagnostics };
    const existingInspection = this.inspect(plan.accountScope);
    if (existingInspection.status === 'unavailable' || existingInspection.diagnostics.length) {
      return { status: 'rejected', diagnostics: existingInspection.diagnostics.length ? existingInspection.diagnostics : [diag(
        'migration.storage-unavailable', 'Os journals desta conta não puderam ser lidos.',
        'Restaure o acesso ao armazenamento antes de iniciar uma migração.') ] };
    }
    const existing = existingInspection.journals.find((item) => item.transactionId === plan.transactionId);
    if (existing) {
      if (!samePlan(existing, plan)) return { status: 'rejected', diagnostics: [diag('migration.transaction-id-conflict',
        'O identificador desta migração já foi usado com outro conjunto de alterações.',
        'Gere um identificador novo; não reutilize um journal para outro plano.')] };
      if (existing.status === 'committed') return { status: 'already-committed', journal: existing };
      if (existing.status === 'recovery-required') return { status: 'rejected', diagnostics: [existing.lastDiagnostic ?? diag(
        'migration.recovery-required', 'A transação exige recuperação explícita.',
        'Use recover com retomada ou rollback depois de revisar o journal.') ] };
      if (existing.status === 'rolling-back') return { status: 'rejected', diagnostics: [diag('migration.rollback-in-progress',
        'O rollback desta transação foi interrompido e precisa ser recuperado explicitamente.',
        'Use recover com retomada para concluir o rollback ou rollback para repeti-lo.') ] };
      if (existing.status === 'rolled-back') return { status: 'rejected', diagnostics: [diag('migration.already-rolled-back',
        'A transação já foi revertida.', 'Gere uma nova prévia e um novo ID se ainda for necessário migrar os dados.')] };
      return { status: 'prepared', journal: existing };
    }
    const diagnostics = [...this.preview(plan)];
    if (diagnostics.length) return { status: 'rejected', diagnostics };

    const journalKey = this.journalKey(plan.accountScope, plan.transactionId);
    const journal: MigrationJournalV1 = {
      format: JOURNAL_FORMAT,
      schemaVersion: JOURNAL_SCHEMA_VERSION,
      accountScope: plan.accountScope,
      transactionId: plan.transactionId,
      migrationId: plan.migrationId,
      status: 'prepared',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      operations: plan.changes.map((change) => ({ ...change, status: 'pending' })),
    };
    try {
      this.storage.setItem(journalKey, JSON.stringify(journal));
      const persisted = this.readJournal(journalKey, plan.accountScope);
      if (persisted.status !== 'valid' || !samePlan(persisted.journal, plan)) {
        return { status: 'storage-failed', diagnostics: [diag('migration.journal-verification-failed',
          'O journal de preparação não pôde ser confirmado; nenhuma chave de dados foi alterada.',
          'Verifique o armazenamento local e inspecione os dados antes de repetir.', journalKey)] };
      }
      return { status: 'prepared', journal: persisted.journal };
    } catch {
      return { status: 'storage-failed', diagnostics: [diag('migration.storage-write-failed',
        'Não foi possível salvar o journal e as cópias originais; nenhum dado foi transformado.',
        'Libere espaço ou restaure o acesso ao armazenamento e tente novamente.', journalKey)] };
    }
  }

  /** Applies one key at a time, so a reload can resume from any persisted checkpoint. */
  step(accountScope: string, transactionId: string): MigrationStepResult {
    const loaded = this.loadJournal(accountScope, transactionId);
    if (loaded.status !== 'valid') return loaded.result;
    let journal = loaded.journal;
    if (journal.status === 'committed') return { status: 'committed', journal };
    if (journal.status === 'rolled-back') return { status: 'rolled-back', journal };
    if (journal.status === 'rolling-back') return { status: 'conflict', journal,
      diagnostics: [diag('migration.rollback-in-progress', 'Esta transação está em fase de rollback.',
        'Use recover para continuar a restauração; ela não pode avançar para commit.')] };
    if (journal.status === 'recovery-required') return { status: 'conflict', journal,
      diagnostics: [journal.lastDiagnostic ?? diag('migration.recovery-required',
        'A operação precisa de recuperação explícita.', 'Escolha retomada ou rollback após revisar o diagnóstico.')] };

    const index = journal.operations.findIndex((operation) => operation.status === 'pending');
    if (index < 0) return this.writeTerminal(journal, 'committed');
    const operation = journal.operations[index];
    let current: string | null;
    try { current = this.storage.getItem(operation.key); }
    catch { return { status: 'storage-failed', journal, diagnostics: [diag('migration.storage-read-failed',
      'A chave atual não pôde ser lida; o journal permanece recuperável.',
      'Restaure o armazenamento e tente retomar ou reverter.', operation.key)] }; }

    if (current !== operation.beforeRaw && current !== operation.afterRaw) {
      const diagnostic = diag('migration.concurrent-change',
        'A chave foi modificada por outra operação; o valor atual foi preservado.',
        'Revise o valor e os backups antes de escolher retomada ou rollback.', operation.key);
      return this.markRecoveryRequired(journal, diagnostic);
    }

    try {
      if (current === operation.beforeRaw) this.writeRaw(operation.key, operation.afterRaw);
      if (this.storage.getItem(operation.key) !== operation.afterRaw) throw new Error('write-verification-failed');
      const operations = journal.operations.map((item, itemIndex) => itemIndex === index ? { ...item, status: 'applied' as const } : item);
      journal = this.updated(journal, { status: 'applying', operations });
      this.writeJournal(journal);
    } catch {
      return { status: 'storage-failed', journal, diagnostics: [diag('migration.storage-write-failed',
        'A gravação falhou; o journal conserva as cópias originais e permite retomada ou rollback.',
        'Restaure o armazenamento e inspecione a transação antes de continuar.', operation.key)] };
    }

    if (journal.operations.every((item) => item.status === 'applied')) return this.writeTerminal(journal, 'committed');
    return { status: 'applied', journal };
  }

  /** Resumes all remaining keys or rolls back only keys still equal to this transaction's output. */
  recover(accountScope: string, transactionId: string, action: MigrationRecoveryAction): MigrationRunResult {
    const loaded = this.loadJournal(accountScope, transactionId);
    if (loaded.status !== 'valid') return {
      status: loaded.result.status === 'storage-failed' ? 'storage-failed' : 'rejected',
      diagnostics: loaded.result.diagnostics,
    };
    let journal = loaded.journal;

    if (action === 'rollback') return this.rollbackJournal(journal);
    if (journal.status === 'committed') return { status: 'already-committed', journal };
    if (journal.status === 'rolled-back') return { status: 'rejected', journal,
      diagnostics: [diag('migration.already-rolled-back', 'Esta transação já foi revertida.',
        'Gere uma nova prévia com outro identificador se ainda for necessário migrar os dados.')] };
    if (journal.status === 'rolling-back') return this.rollbackJournal(journal);

    if (journal.status === 'recovery-required') journal = this.updated(journal, { status: 'applying', lastDiagnostic: undefined });
    try { this.writeJournal(journal); }
    catch { return { status: 'storage-failed', journal, diagnostics: [diag('migration.journal-write-failed',
      'O estado de recuperação não pôde ser salvo.', 'Restaure o acesso ao armazenamento e tente novamente.')] };
    }
    while (true) {
      const result = this.step(accountScope, transactionId);
      if (result.status === 'applied') { journal = result.journal; continue; }
      if (result.status === 'committed') return { status: 'committed', journal: result.journal };
      if (result.status === 'conflict') return { status: 'recovery-required', journal: result.journal,
        diagnostics: result.diagnostics };
      if (result.status === 'rolled-back') return { status: 'rolled-back', journal: result.journal };
      return { status: 'storage-failed', journal: result.journal ?? journal, diagnostics: result.diagnostics };
    }
  }

  private rollbackJournal(initial: MigrationJournalV1): MigrationRunResult {
    let journal = initial;
    if (journal.status === 'committed') return { status: 'rejected', journal,
      diagnostics: [diag('migration.already-committed', 'Uma migração concluída não pode ser revertida por recuperação.',
        'Os bytes originais continuam arquivados no journal; restaure-os somente por uma operação explícita revisada.')] };
    if (journal.status === 'rolled-back') return { status: 'rolled-back', journal };

    if (journal.status !== 'rolling-back') {
      journal = this.updated(journal, { status: 'rolling-back', lastDiagnostic: undefined });
      try { this.writeJournal(journal); }
      catch { return { status: 'storage-failed', journal: initial, diagnostics: [diag('migration.journal-write-failed',
        'A fase de rollback não pôde ser registrada; nenhuma chave foi restaurada.',
        'Restaure o armazenamento e repita o rollback.')] };
      }
    } else if (journal.lastDiagnostic) {
      journal = this.updated(journal, { lastDiagnostic: undefined });
      try { this.writeJournal(journal); }
      catch { return { status: 'storage-failed', journal: initial, diagnostics: [diag('migration.journal-write-failed',
        'O diagnóstico anterior não pôde ser limpo antes da nova tentativa de rollback.',
        'Restaure o armazenamento e inspecione novamente antes de continuar.')] };
      }
    }

    for (let index = journal.operations.length - 1; index >= 0; index--) {
      const operation = journal.operations[index];
      let current: string | null;
      try { current = this.storage.getItem(operation.key); }
      catch { return { status: 'storage-failed', journal, diagnostics: [diag('migration.storage-read-failed',
        'O rollback foi interrompido porque uma chave não pôde ser lida.',
        'Restaure o armazenamento e repita a recuperação.', operation.key)] }; }

      if (current !== operation.beforeRaw && current !== operation.afterRaw) {
        const diagnostic = diag('migration.concurrent-change',
          'O rollback encontrou bytes diferentes da origem e do resultado desta transação; eles foram preservados.',
          'Revise o valor antes de fazer qualquer restauração manual.', operation.key);
        const marked = this.markRollbackConflict(journal, diagnostic);
        if (marked.status === 'conflict') return { status: 'recovery-required', journal: marked.journal, diagnostics: marked.diagnostics };
        return { status: 'storage-failed', ...(marked.journal ? { journal: marked.journal } : {}), diagnostics: marked.diagnostics };
      }

      try {
        if (current === operation.afterRaw) this.writeRaw(operation.key, operation.beforeRaw);
        if (this.storage.getItem(operation.key) !== operation.beforeRaw) throw new Error('rollback-verification-failed');
        if (operation.status !== 'restored') {
          journal = this.updated(journal, { status: 'rolling-back', operations: setOperationStatus(journal.operations, index, 'restored') });
          this.writeJournal(journal);
        }
      } catch {
        return { status: 'storage-failed', journal, diagnostics: [diag('migration.rollback-failed',
          'O armazenamento interrompeu o rollback; os bytes originais continuam no journal.',
          'Restaure espaço/acesso e use recover para continuar a restauração.', operation.key)] };
      }
    }

    const terminal = this.writeTerminal(journal, 'rolled-back');
    if (terminal.status === 'rolled-back') return { status: 'rolled-back', journal: terminal.journal };
    if (terminal.status === 'committed') return { status: 'recovery-required', journal: terminal.journal, diagnostics: [diag(
      'migration.rollback-terminal-invalid', 'O journal retornou um estado final incompatível com o rollback.',
      'Preserve os dados e revise o journal antes de continuar.')] };
    return { status: 'storage-failed', ...(terminal.journal ? { journal: terminal.journal } : {}), diagnostics: terminal.diagnostics };
  }

  /** Runs a prepared transaction to completion; failures trigger a guarded rollback. */
  run(plan: MigrationPlan): MigrationRunResult {
    const begun = this.begin(plan);
    if (begun.status === 'already-committed') return { status: 'already-committed', journal: begun.journal };
    if (begun.status !== 'prepared') return { status: begun.status, diagnostics: begun.diagnostics };
    while (true) {
      const step = this.step(plan.accountScope, plan.transactionId);
      if (step.status === 'applied') continue;
      if (step.status === 'committed') return { status: 'committed', journal: step.journal };
      if (step.status === 'rolled-back') return { status: 'rolled-back', journal: step.journal };
      const rollback = this.recover(plan.accountScope, plan.transactionId, 'rollback');
      if (rollback.status === 'rolled-back') return rollback;
      return { status: 'recovery-required', diagnostics: [...step.diagnostics, ...('diagnostics' in rollback ? rollback.diagnostics : [])],
        ...('journal' in rollback && rollback.journal ? { journal: rollback.journal } : {}) };
    }
  }

  inspect(accountScope: string): MigrationJournalInspection {
    if (!isValidScope(accountScope)) return { status: 'available', journals: [], diagnostics: [diag('migration.scope-invalid',
      'O escopo de conta local está vazio ou inválido.', 'Entre em uma conta válida antes de inspecionar migrações.')] };
    const prefix = this.accountJournalPrefix(accountScope);
    const journals: MigrationJournalV1[] = [];
    const diagnostics: MigrationDiagnostic[] = [];
    try {
      const keys: string[] = [];
      for (let index = 0; index < this.storage.length; index++) {
        const key = this.storage.key(index);
        if (key?.startsWith(prefix)) keys.push(key);
      }
      for (const key of keys) {
        const read = this.readJournal(key, accountScope);
        if (read.status === 'valid') journals.push(read.journal);
        else if (read.status === 'invalid' || read.status === 'incompatible') diagnostics.push(read.diagnostic);
      }
      journals.sort((left, right) => left.createdAt.localeCompare(right.createdAt) || left.transactionId.localeCompare(right.transactionId));
      return { status: 'available', journals, diagnostics };
    } catch {
      return { status: 'unavailable', journals, diagnostics: [diag('migration.storage-unavailable',
        'O journal da conta não pôde ser enumerado.', 'Restaure o acesso ao armazenamento local e tente novamente.')] };
    }
  }

  private loadJournal(accountScope: string, transactionId: string):
    | { status: 'valid'; journal: MigrationJournalV1 }
    | { status: 'invalid'; result: MigrationLoadFailure } {
    if (!isValidScope(accountScope) || !isValidTransactionId(transactionId)) return { status: 'invalid', result: {
      status: 'invalid', diagnostics: [diag('migration.identity-invalid', 'A conta ou transação está inválida.',
        'Use o identificador da transação exibido pela prévia.')],
    } };
    const key = this.journalKey(accountScope, transactionId);
    const read = this.readJournal(key, accountScope);
    if (read.status === 'valid') return read;
    if (read.status === 'missing') return { status: 'invalid', result: { status: 'missing', diagnostics: [diag(
      'migration.journal-missing', 'O journal solicitado não existe.',
      'Inspecione as transações desta conta e use um identificador disponível.', key)] } };
    return { status: 'invalid', result: { status: 'invalid', diagnostics: [read.diagnostic] } };
  }

  private readJournal(key: string, accountScope: string):
    | { status: 'valid'; journal: MigrationJournalV1 }
    | { status: 'missing' }
    | { status: 'invalid' | 'incompatible'; diagnostic: MigrationDiagnostic } {
    let raw: string | null;
    try { raw = this.storage.getItem(key); }
    catch { return { status: 'invalid', diagnostic: diag('migration.storage-unavailable',
      'Um journal não pôde ser lido.', 'Restaure o acesso ao armazenamento local e inspecione novamente.', key) }; }
    if (raw === null) return { status: 'missing' };
    let value: unknown;
    try { value = JSON.parse(raw); }
    catch { return { status: 'invalid', diagnostic: diag('migration.journal-corrupt',
      'O journal está malformado e foi preservado.', 'Não inicie outra migração; preserve os bytes e revise um backup.', key) }; }
    if (!isRecord(value) || value['format'] !== JOURNAL_FORMAT || !Number.isSafeInteger(value['schemaVersion'])) {
      return { status: 'invalid', diagnostic: diag('migration.journal-invalid',
        'O journal não satisfaz o contrato esperado e foi preservado.', 'Preserve os bytes e revise a transação manualmente.', key) };
    }
    if (value['schemaVersion'] !== JOURNAL_SCHEMA_VERSION) return { status: 'incompatible', diagnostic: diag(
      'migration.journal-incompatible', 'O journal usa uma versão estrutural incompatível e foi preservado.',
      'Use uma versão compatível do aplicativo para recuperar esta transação.', key) };
    if (!isJournal(value, accountScope)) return { status: 'invalid', diagnostic: diag('migration.journal-invalid',
      'O journal contém campos ou operações inválidos e foi preservado.', 'Preserve os bytes e revise a transação manualmente.', key) };
    return { status: 'valid', journal: value };
  }

  private markRecoveryRequired(journal: MigrationJournalV1, diagnostic: MigrationDiagnostic): MigrationConflictStepResult {
    const next = this.updated(journal, { status: 'recovery-required', lastDiagnostic: diagnostic });
    try { this.writeJournal(next); }
    catch { return { status: 'storage-failed', journal, diagnostics: [diagnostic, diag('migration.journal-write-failed',
      'O diagnóstico não pôde ser registrado; os dados encontrados foram preservados.',
      'Restaure o armazenamento e inspecione novamente.')] };
    }
    return { status: 'conflict', journal: next, diagnostics: [diagnostic] };
  }

  private markRollbackConflict(journal: MigrationJournalV1, diagnostic: MigrationDiagnostic): MigrationConflictStepResult {
    const next = this.updated(journal, { status: 'rolling-back', lastDiagnostic: diagnostic });
    try { this.writeJournal(next); }
    catch { return { status: 'storage-failed', journal, diagnostics: [diagnostic, diag('migration.journal-write-failed',
      'O conflito não pôde ser registrado; os dados encontrados foram preservados.',
      'Restaure o armazenamento e inspecione novamente.')] };
    }
    return { status: 'conflict', journal: next, diagnostics: [diagnostic] };
  }

  private writeTerminal(journal: MigrationJournalV1, status: 'committed' | 'rolled-back'): MigrationTerminalStepResult {
    const terminal = this.updated(journal, { status });
    try {
      this.writeJournal(terminal);
      return { status, journal: terminal };
    } catch {
      return { status: 'storage-failed', journal, diagnostics: [diag('migration.journal-write-failed',
        'Os dados foram processados, mas o estado final do journal não pôde ser salvo.',
        'Inspecione o journal e escolha retomada ou rollback depois de restaurar o armazenamento.')] };
    }
  }

  private writeJournal(journal: MigrationJournalV1): void {
    this.storage.setItem(this.journalKey(journal.accountScope, journal.transactionId), JSON.stringify(journal));
  }

  private writeRaw(key: string, raw: string | null): void {
    if (raw === null) this.storage.removeItem(key);
    else this.storage.setItem(key, raw);
  }

  private updated(journal: MigrationJournalV1, changes: Partial<MigrationJournalV1>): MigrationJournalV1 {
    const next = { ...journal, ...changes, updatedAt: new Date().toISOString() };
    if (changes.lastDiagnostic === undefined && Object.prototype.hasOwnProperty.call(changes, 'lastDiagnostic')) delete next.lastDiagnostic;
    return next;
  }

  private journalKey(accountScope: string, transactionId: string): string {
    return `${this.accountJournalPrefix(accountScope)}${transactionId}`;
  }

  private accountJournalPrefix(accountScope: string): string { return `${JOURNAL_ROOT}.${accountScope.length}.${accountScope}.`; }
}

function validatePlanIdentity(plan: MigrationPlan): MigrationDiagnostic[] {
  if (!isRecord(plan) || !isValidScope(plan.accountScope) || !isValidTransactionId(plan.transactionId)
    || typeof plan.migrationId !== 'string' || !plan.migrationId.trim() || plan.migrationId.length > MAX_MIGRATION_ID_LENGTH) {
    return [diag('migration.plan-invalid', 'A identidade da migração está inválida.',
      'Use uma conta, migração e transação identificáveis e versionadas.')];
  }
  return [];
}

function validatePlan(plan: MigrationPlan): MigrationDiagnostic[] {
  const identityDiagnostics = validatePlanIdentity(plan);
  if (identityDiagnostics.length) return identityDiagnostics;
  if (!Array.isArray(plan.changes) || plan.changes.length === 0 || plan.changes.length > MAX_OPERATIONS) {
    return [diag('migration.operations-invalid', `A transação precisa conter de 1 a ${MAX_OPERATIONS} chaves.`,
      'Gere um plano limitado aos agregados necessários.')];
  }
  const seen = new Set<string>();
  const diagnostics: MigrationDiagnostic[] = [];
  for (const change of plan.changes) {
    const candidate: unknown = change;
    if (!isRecord(candidate) || typeof candidate['key'] !== 'string' || !isAccountDataKey(candidate['key'], plan.accountScope)
      || (candidate['beforeRaw'] !== null && typeof candidate['beforeRaw'] !== 'string')
      || (candidate['afterRaw'] !== null && typeof candidate['afterRaw'] !== 'string')) {
      diagnostics.push(diag('migration.key-invalid', 'Uma chave não pertence ao escopo local desta conta.',
        'Use somente chaves account-scoped do projeto; outras contas e o próprio journal são protegidos.', isRecord(candidate) ? String(candidate['key'] ?? '') : undefined));
      continue;
    }
    const key = candidate['key'];
    const beforeRaw = candidate['beforeRaw'] as string | null;
    const afterRaw = candidate['afterRaw'] as string | null;
    if (seen.has(key)) diagnostics.push(diag('migration.key-duplicate', 'A mesma chave aparece mais de uma vez no plano.',
      'Consolide as transformações da chave em uma única operação.', key));
    seen.add(key);
    if (beforeRaw === afterRaw) diagnostics.push(diag('migration.no-op',
      'Uma operação não pode regravar bytes idênticos como se fosse migração.', 'Remova a chave sem alteração do plano.', key));
    for (const raw of [beforeRaw, afterRaw]) {
      if (raw !== null) {
        try { JSON.parse(raw); }
        catch { diagnostics.push(diag('migration.record-invalid',
          'A origem ou o destino não contém JSON válido; nenhum dado foi alterado.',
          'Inspecione e preserve o registro inválido antes de propor uma transformação.', key)); break; }
      }
    }
  }
  return diagnostics;
}

function isJournal(value: Record<string, unknown>, scope: string): value is Record<string, unknown> & MigrationJournalV1 {
  const expected = ['format', 'schemaVersion', 'accountScope', 'transactionId', 'migrationId', 'status', 'createdAt', 'updatedAt', 'operations'];
  const allowed = [...expected, 'lastDiagnostic'];
  const keys = Object.keys(value);
  if (keys.some((key) => !allowed.includes(key)) || expected.some((key) => !Object.prototype.hasOwnProperty.call(value, key))) return false;
  if (value['accountScope'] !== scope || !isValidTransactionId(value['transactionId'])
    || typeof value['migrationId'] !== 'string' || !value['migrationId'].trim()
    || !['prepared', 'applying', 'rolling-back', 'committed', 'rolled-back', 'recovery-required'].includes(String(value['status']))
    || typeof value['createdAt'] !== 'string' || typeof value['updatedAt'] !== 'string'
    || !Array.isArray(value['operations']) || value['operations'].length === 0 || value['operations'].length > MAX_OPERATIONS) return false;
  if (value['lastDiagnostic'] !== undefined && !isDiagnostic(value['lastDiagnostic'])) return false;
  const seen = new Set<string>();
  for (const raw of value['operations']) {
    if (!isRecord(raw) || !isAccountDataKey(String(raw['key'] ?? ''), scope)
      || (raw['status'] !== 'pending' && raw['status'] !== 'applied' && raw['status'] !== 'restored')
      || (raw['beforeRaw'] !== null && typeof raw['beforeRaw'] !== 'string')
      || (raw['afterRaw'] !== null && typeof raw['afterRaw'] !== 'string')
      || seen.has(String(raw['key']))) return false;
    const rawKeys = Object.keys(raw).sort();
    if (rawKeys.join('|') !== 'afterRaw|beforeRaw|key|status') return false;
    seen.add(String(raw['key']));
  }
  return true;
}

function isDiagnostic(value: unknown): value is MigrationDiagnostic {
  return isRecord(value) && typeof value['code'] === 'string' && typeof value['message'] === 'string'
    && typeof value['remedy'] === 'string' && (value['key'] === undefined || typeof value['key'] === 'string')
    && Object.keys(value).every((key) => ['code', 'message', 'remedy', 'key'].includes(key));
}

function samePlan(journal: MigrationJournalV1, plan: MigrationPlan): boolean {
  return journal.accountScope === plan.accountScope && journal.transactionId === plan.transactionId
    && journal.migrationId === plan.migrationId && journal.operations.length === plan.changes.length
    && journal.operations.every((operation, index) => operation.key === plan.changes[index].key
      && operation.beforeRaw === plan.changes[index].beforeRaw && operation.afterRaw === plan.changes[index].afterRaw);
}

function isIncomplete(journal: MigrationJournalV1): boolean {
  return journal.status === 'prepared' || journal.status === 'applying'
    || journal.status === 'rolling-back' || journal.status === 'recovery-required';
}

function setOperationStatus(
  operations: readonly MigrationJournalOperation[], index: number, status: MigrationJournalOperation['status'],
): MigrationJournalOperation[] {
  return operations.map((item, itemIndex) => itemIndex === index ? { ...item, status } : item);
}

function isValidScope(scope: unknown): scope is string {
  return typeof scope === 'string' && scope.length > 0 && scope.length <= 300 && !/[\\/\s]/.test(scope);
}

function isValidTransactionId(id: unknown): id is string {
  return typeof id === 'string' && id.length > 0 && id.length <= MAX_TRANSACTION_ID_LENGTH && /^[a-zA-Z0-9._-]+$/.test(id);
}

function isAccountDataKey(key: string, scope: string): boolean {
  if (!key.startsWith('amandoka-magicka.') || key.startsWith(`${JOURNAL_ROOT}.`)) return false;
  const roots = [
    `amandoka-magicka.characters.${scope}`,
    `amandoka-magicka.active-content-selection.${scope}`,
    `amandoka-magicka.content-usage-bindings.${scope}`,
  ];
  return roots.includes(key);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function diag(code: string, message: string, remedy: string, key?: string): MigrationDiagnostic {
  return { code, message, remedy, ...(key ? { key } : {}) };
}
