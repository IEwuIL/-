import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  applyCandidateItemToProject,
  createDefaultWorkbenchProject,
  deepEqualJson,
  evaluateDshCandidateItem,
  exportWorkbenchProject,
  exportWorkbenchToCaContract,
  finalizeApprovedDshCommit,
  importCaContractToWorkbench,
  parseDshSubmission,
  previewAcceptedCommit,
  validateCaContractDocument,
} from '../src/workbench';

const ROOT = process.cwd();

function readJsonText(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function runTests(): void {
  let passed = 0;
  const test = (name: string, fn: () => void) => {
    fn();
    passed++;
    console.log(`PASS [${passed}] ${name}`);
  };

  // Load fixtures
  const contractRawText = readJsonText('tests/fixtures_ca_contract.json');
  const contractJson = JSON.parse(contractRawText) as Record<string, unknown>;
  const proposalFixtureText = readJsonText('tests/ca_proposal_fixture_TEST_ONLY.json');
  const proposalFixtureJson = JSON.parse(proposalFixtureText) as Record<string, unknown>;

  const imported = importCaContractToWorkbench(contractJson);
  assert.equal(imported.ok, true, 'CA contract fixture must import cleanly');
  assert.ok(imported.project, 'Imported project must exist');
  const baseProject = imported.project;
  const baseExport = exportWorkbenchProject(baseProject);

  // 1. End-to-end fixture flow: import CA contract + CA proposal (modify 残月) -> approve -> commit -> export CA contract
  test('E2E: CA contract v0.1.1 + 残月 modify proposal -> paired field -> approve -> export', () => {
    const parsed = parseDshSubmission(proposalFixtureText, baseProject, baseExport.fingerprint);
    assert.equal(parsed.ok, true, `Expected parse ok, got errors: ${parsed.errors.join('; ')}`);
    assert.ok(parsed.batch, 'Batch must exist');
    assert.equal(parsed.batch.items.length, 1);

    const item = parsed.batch.items[0];
    assert.equal(item.target_id, 'char_canyue');
    assert.equal(item.op, 'modify');

    // Unapproved (pending) leaves official data unchanged
    const pendingPreview = previewAcceptedCommit(baseProject, [parsed.batch]);
    assert.equal(pendingPreview.safeToCommit, false);
    assert.equal(deepEqualJson(pendingPreview.mergedProject, baseProject), true);

    const ev = evaluateDshCandidateItem(item, baseProject);
    assert.equal(ev.staleConflict, false, `Unexpected staleConflict: ${ev.staleReason}`);
    assert.equal(ev.missingTarget, false);

    // Pairwise field name display check: display_name <-> name
    const nameDiff = ev.fieldDiffs.find((d) => d.key === 'name');
    assert.ok(nameDiff, 'Expected diff on workbench field "name"');
    assert.equal(nameDiff.contractKey, 'display_name');
    assert.equal(nameDiff.workbenchKey, 'name');
    assert.equal(nameDiff.pairedLabel, 'display_name ↔ name');
    assert.equal(nameDiff.originalValue, '残月');
    assert.equal(nameDiff.candidateValue, '残月·蚀');

    // Approve and commit
    const approvedBatch = {
      ...parsed.batch,
      items: [{ ...item, decision: 'accepted' as const }],
    };
    const preview = previewAcceptedCommit(baseProject, [approvedBatch]);
    assert.equal(preview.safeToCommit, true, `Blocking errors: ${JSON.stringify(preview.blockingErrors)}`);
    assert.equal(preview.staleConflicts.length, 0);

    const commitRes = finalizeApprovedDshCommit({
      officialProject: baseProject,
      officialFingerprintBefore: baseExport.fingerprint,
      batches: [approvedBatch],
    });

    // Export back to CA contract and verify display_name + preserved base_fingerprint traceability
    const exportedCa = exportWorkbenchToCaContract(commitRes.nextProject);
    assert.equal(
      exportedCa.validation.valid,
      true,
      `CA validation errors: ${JSON.stringify(exportedCa.validation.errors)}`
    );
    const updatedCanyue = exportedCa.doc.collections.characters.find(
      (c) => c.id === 'char_canyue'
    );
    assert.ok(updatedCanyue, 'char_canyue must exist in exported CA contract');
    assert.equal(updatedCanyue.display_name, '残月·蚀');
    assert.equal(
      exportedCa.doc.meta.source_snapshot_hash,
      (contractJson.meta as Record<string, unknown>).source_snapshot_hash
    );

    const expectedProposalFp = String(proposalFixtureJson.base_fingerprint);
    assert.equal(commitRes.auditRecord.base_fingerprint_before, baseExport.fingerprint);
    assert.ok(
      commitRes.auditRecord.proposal_base_fingerprints?.includes(expectedProposalFp),
      'Audit record must preserve proposal base_fingerprint'
    );
    assert.ok(
      commitRes.nextProject.ca_contract?.dsh_base_fingerprints?.includes(expectedProposalFp),
      'Project ca_contract meta must preserve DSH base_fingerprint'
    );
  });

  // 2. P1 + P2: Collection mapping (weapons/armors/accessories -> equipments, chests -> chests_and_nodes) + notices + unknown fields preserved
  test('P1/P2: CA domain collection mapping, pairwise labels, visible notices, and unknown field preservation', () => {
    const firstWeapon = baseProject.databases.equipments.find((e) => e.equipment_kind === 'weapon');
    const firstChest = baseProject.databases.chests_and_nodes[0];
    const firstMonster = baseProject.databases.monsters[0];
    assert.ok(firstWeapon && firstChest && firstMonster, 'Fixture must have weapon, chest, monster');

    const proposal = {
      package_type: 'cthulhu_abyss_dsh_proposal',
      proposal_version: '1.0.0',
      schema_version: '0.1.1',
      project_id: 'clthulhu-abyss',
      base_fingerprint: baseExport.fingerprint,
      source: 'DSH-Domain-Test',
      submitted_at: '2026-12-04T15:05:00+08:00',
      operations: [
        {
          operation_id: 'op_weapon',
          scope: 'database',
          collection: 'weapons',
          target_id: firstWeapon.id,
          op: 'modify',
          original_value: { id: firstWeapon.id, display_name: firstWeapon.name },
          candidate_value: {
            id: firstWeapon.id,
            display_name: `${firstWeapon.name}·精炼`,
            custom_forge_tag: 'ca_extra_v1',
          },
          reason: 'weapons -> equipments 映射与扩展字段保留',
        },
        {
          operation_id: 'op_armor_add',
          scope: 'database',
          collection: 'armors',
          target_id: 'armor_test_linen_robe',
          op: 'add',
          original_value: null,
          candidate_value: {
            id: 'armor_test_linen_robe',
            display_name: '试作亚麻长袍',
            quality: 'common',
            slot: 'top',
            effects: ['物理防御 +2'],
          },
          reason: 'armors -> equipments 映射',
        },
        {
          operation_id: 'op_accessory_add',
          scope: 'database',
          collection: 'accessories',
          target_id: 'acc_test_scarab_ring',
          op: 'add',
          original_value: null,
          candidate_value: {
            id: 'acc_test_scarab_ring',
            display_name: '试作圣甲虫戒',
            quality: 'fine',
            slot: 'ring',
            effects: ['感知 +1'],
          },
          reason: 'accessories -> equipments 映射',
        },
        {
          operation_id: 'op_chest',
          scope: 'database',
          collection: 'chests',
          target_id: firstChest.id,
          op: 'modify',
          original_value: {
            id: firstChest.id,
            contents: firstChest.loot_item_ids ?? [],
          },
          candidate_value: {
            id: firstChest.id,
            contents: [...(firstChest.loot_item_ids ?? []), firstWeapon.id],
          },
          reason: 'chests -> chests_and_nodes 与 contents <-> loot_item_ids 映射',
        },
        {
          operation_id: 'op_monster',
          scope: 'database',
          collection: 'monsters',
          target_id: firstMonster.id,
          op: 'modify',
          original_value: {
            id: firstMonster.id,
            display_name: firstMonster.name,
            drops: firstMonster.drop_item_ids ?? [],
          },
          candidate_value: {
            id: firstMonster.id,
            display_name: firstMonster.name,
            drops: [...(firstMonster.drop_item_ids ?? []), firstWeapon.id],
          },
          reason: 'monsters drops <-> drop_item_ids 对照',
        },
      ],
    };

    const parsed = parseDshSubmission(JSON.stringify(proposal), baseProject, baseExport.fingerprint);
    assert.equal(parsed.ok, true, `Parse errors: ${parsed.errors.join('; ')}`);
    assert.ok(parsed.batch);
    assert.equal(parsed.batch.items.length, 5);

    const [itWeapon, itArmor, itAcc, itChest, itMon] = parsed.batch.items;
    assert.equal(itWeapon.collection, 'equipments');
    assert.equal(itWeapon.source_collection, 'weapons');
    assert.equal(itArmor.collection, 'equipments');
    assert.equal(itArmor.source_collection, 'armors');
    assert.equal(itArmor.candidate_value?.equipment_kind, 'armor');
    assert.equal(itAcc.collection, 'equipments');
    assert.equal(itAcc.source_collection, 'accessories');
    assert.equal(itAcc.candidate_value?.equipment_kind, 'accessory');
    assert.equal(itChest.collection, 'chests_and_nodes');
    assert.equal(itChest.source_collection, 'chests');

    // Mapping notices must be surfaced on batch & items
    assert.ok(
      parsed.batch.unsupported_or_extra_notices.some((n) => n.includes('已按契约域映射：weapons → equipments'))
    );
    assert.ok(
      parsed.batch.unsupported_or_extra_notices.some((n) => n.includes('已按契约域映射：chests → chests_and_nodes'))
    );
    assert.ok(
      itWeapon.mapping_notices?.some((n) => n.includes('custom_forge_tag'))
    );

    const evChest = evaluateDshCandidateItem(itChest, baseProject);
    const contentsDiff = evChest.fieldDiffs.find((d) => d.key === 'loot_item_ids');
    assert.ok(contentsDiff, 'Expected loot_item_ids diff');
    assert.equal(contentsDiff.pairedLabel, 'contents ↔ loot_item_ids');

    const evMon = evaluateDshCandidateItem(itMon, baseProject);
    const dropsDiff = evMon.fieldDiffs.find((d) => d.key === 'drop_item_ids');
    assert.ok(dropsDiff, 'Expected drop_item_ids diff');
    assert.equal(dropsDiff.pairedLabel, 'drops ↔ drop_item_ids');

    const evWeapon = evaluateDshCandidateItem(itWeapon, baseProject);
    const extraDiff = evWeapon.fieldDiffs.find((d) => d.key === 'custom_forge_tag');
    assert.ok(extraDiff && extraDiff.isUnknownField, 'Extra field should be flagged as preserved extension field');

    // Unknown field preserved after apply
    const appliedWeaponProj = applyCandidateItemToProject(baseProject, {
      ...itWeapon,
      decision: 'accepted',
    });
    const savedWeapon = appliedWeaponProj.databases.equipments.find((e) => e.id === firstWeapon.id);
    assert.equal((savedWeapon as Record<string, unknown>)?.custom_forge_tag, 'ca_extra_v1');
  });

  // 3. P1: accepted_fields dual-name compatibility (contract name vs workbench name) + unknown field warning
  test('P1: accepted_fields accepts both contract & workbench field names and warns explicitly on unknown fields', () => {
    const dualProposal = {
      package_type: 'cthulhu_abyss_dsh_proposal',
      proposal_version: '1.0.0',
      schema_version: '0.1.1',
      project_id: 'clthulhu-abyss',
      base_fingerprint: baseExport.fingerprint,
      source: 'DSH-Partial-Test',
      submitted_at: '2026-12-04T15:10:00+08:00',
      operations: [
        {
          operation_id: 'op_af_contract',
          scope: 'database',
          collection: 'characters',
          target_id: 'char_canyue',
          op: 'modify',
          accepted_fields: ['display_name', 'ghost_unknown_field'],
          original_value: {
            id: 'char_canyue',
            display_name: '残月',
            traits: ['冒险家：提高10%获得的经验值。'],
          },
          candidate_value: {
            id: 'char_canyue',
            display_name: '残月·局部契约名',
            traits: ['不应被采纳的特性改动'],
          },
          reason: '测试契约字段名 accepted_fields 与未知字段显式提示',
        },
        {
          operation_id: 'op_af_workbench',
          scope: 'database',
          collection: 'characters',
          target_id: 'char_wujiaoniao',
          op: 'modify',
          accepted_fields: ['name'],
          original_value: {
            id: 'char_wujiaoniao',
            display_name: '无脚鸟',
            traits: ['先机：进入战斗必定[先攻]'],
          },
          candidate_value: {
            id: 'char_wujiaoniao',
            display_name: '无脚鸟·工作台名',
            traits: ['不应被采纳的特性改动2'],
          },
          reason: '测试工作台字段名 accepted_fields',
        },
      ],
    };

    const parsed = parseDshSubmission(
      JSON.stringify(dualProposal),
      baseProject,
      baseExport.fingerprint
    );
    assert.equal(parsed.ok, true);
    assert.ok(parsed.batch);

    // Unknown field warning must NOT be silently ignored
    assert.ok(
      parsed.warnings.some((w) => w.includes('ghost_unknown_field')),
      'Unknown field in accepted_fields must emit explicit parse warning'
    );

    const [itContractAf, itWorkbenchAf] = parsed.batch.items;
    assert.deepEqual(itContractAf.unknown_accepted_fields, ['ghost_unknown_field']);
    assert.ok(itContractAf.accepted_fields?.includes('name'));

    const evContract = evaluateDshCandidateItem(itContractAf, baseProject);
    assert.ok(
      evContract.acceptedFieldResolution?.unknownFields.includes('ghost_unknown_field'),
      'Evaluation must surface unknown accepted_fields'
    );
    assert.ok(
      evContract.itemValidation.issues.some((i) => i.detail.includes('ghost_unknown_field')),
      'Validation issues must surface unknown accepted_fields'
    );

    // Apply both partial-accepted items and confirm ONLY name changed, traits stayed untouched!
    let nextProj = applyCandidateItemToProject(baseProject, {
      ...itContractAf,
      decision: 'accepted',
    });
    nextProj = applyCandidateItemToProject(nextProj, {
      ...itWorkbenchAf,
      decision: 'accepted',
    });

    const canyue = nextProj.databases.characters.find((c) => c.id === 'char_canyue');
    const wujiaoniao = nextProj.databases.characters.find((c) => c.id === 'char_wujiaoniao');
    assert.equal(canyue?.name, '残月·局部契约名');
    assert.deepEqual(canyue?.traits, ['冒险家：提高10%获得的经验值。']);
    assert.equal(wujiaoniao?.name, '无脚鸟·工作台名');
    assert.deepEqual(wujiaoniao?.traits, ['先机：进入战斗必定[先攻]']);
  });

  // 4. P3: Explicit rejection for CA floors proposals (no silent rejection)
  test('P3: CA contract floors proposals reject explicitly with whole-project import guidance', () => {
    const floorProposal = {
      package_type: 'cthulhu_abyss_dsh_proposal',
      proposal_version: '1.0.0',
      schema_version: '0.1.1',
      project_id: 'clthulhu-abyss',
      source: 'DSH-Floor-Test',
      submitted_at: '2026-12-04T15:15:00+08:00',
      operations: [
        {
          operation_id: 'op_floor_1',
          scope: 'database',
          collection: 'floors',
          target_id: 'floor_01',
          op: 'modify',
          candidate_value: { id: 'floor_01', floor_no: 1 },
          reason: '尝试修改楼层',
        },
      ],
    };

    const parsed = parseDshSubmission(
      JSON.stringify(floorProposal),
      baseProject,
      baseExport.fingerprint
    );
    assert.equal(parsed.ok, false);
    assert.ok(
      parsed.errors.some((e) => e.includes('楼层变更请用整份工程导入')),
      `Expected explicit floors guidance error, got: ${parsed.errors.join('; ')}`
    );
  });

  // 5. All 4 Rejection Scenarios: stale original_value, missing target_id, candidate_value.id != target_id, unapproved unchanged
  test('Rejection scenarios: stale baseline, missing target ID, mismatched candidate ID, and unapproved safety', () => {
    // 5a: Stale original_value
    const staleProposal = {
      package_type: 'cthulhu_abyss_dsh_proposal',
      proposal_version: '1.0.0',
      schema_version: '0.1.1',
      project_id: 'clthulhu-abyss',
      source: 'DSH-Stale',
      submitted_at: '2026-12-04T15:20:00+08:00',
      operations: [
        {
          operation_id: 'op_stale',
          scope: 'database',
          collection: 'characters',
          target_id: 'char_canyue',
          op: 'modify',
          original_value: {
            id: 'char_canyue',
            display_name: '已经被改过的过时名称',
          },
          candidate_value: {
            id: 'char_canyue',
            display_name: '新名称',
          },
        },
      ],
    };
    const parsedStale = parseDshSubmission(
      JSON.stringify(staleProposal),
      baseProject,
      baseExport.fingerprint
    );
    assert.equal(parsedStale.ok, true);
    const evStale = evaluateDshCandidateItem(parsedStale.batch!.items[0], baseProject);
    assert.equal(evStale.staleConflict, true, 'Stale original_value must trigger staleConflict');

    const previewStale = previewAcceptedCommit(baseProject, [
      {
        ...parsedStale.batch!,
        items: [{ ...parsedStale.batch!.items[0], decision: 'accepted' }],
      },
    ]);
    assert.equal(previewStale.staleConflicts.length, 1);

    // 5b: Non-existent target_id
    const missingIdProposal = {
      package_type: 'cthulhu_abyss_dsh_proposal',
      proposal_version: '1.0.0',
      schema_version: '0.1.1',
      project_id: 'clthulhu-abyss',
      source: 'DSH-Missing',
      submitted_at: '2026-12-04T15:20:00+08:00',
      operations: [
        {
          operation_id: 'op_missing_mod',
          scope: 'database',
          collection: 'characters',
          target_id: 'char_nonexistent_999',
          op: 'modify',
          original_value: { id: 'char_nonexistent_999', display_name: '幽灵角色' },
          candidate_value: { id: 'char_nonexistent_999', display_name: '幽灵角色改' },
        },
      ],
    };
    const parsedMissing = parseDshSubmission(
      JSON.stringify(missingIdProposal),
      baseProject,
      baseExport.fingerprint
    );
    assert.equal(parsedMissing.ok, true);
    const missingItem = parsedMissing.batch!.items[0];
    const evMissing = evaluateDshCandidateItem(missingItem, baseProject);
    assert.equal(evMissing.missingTarget, true, 'Missing target_id must be flagged');
    // Must NEVER silently insert on modify
    const afterMissingApply = applyCandidateItemToProject(baseProject, missingItem);
    assert.equal(
      afterMissingApply.databases.characters.some((c) => c.id === 'char_nonexistent_999'),
      false,
      'modify on missing target_id must never insert a new record'
    );
    const previewMissing = previewAcceptedCommit(baseProject, [
      {
        ...parsedMissing.batch!,
        items: [{ ...missingItem, decision: 'accepted' }],
      },
    ]);
    assert.equal(previewMissing.safeToCommit, false, 'Missing target must block safeToCommit');
    assert.ok(previewMissing.blockingErrors.some((e) => e.title.includes('目标 ID 不存在')));

    // 5c: candidate_value.id !== target_id
    const mismatchProposal = {
      package_type: 'cthulhu_abyss_dsh_proposal',
      proposal_version: '1.0.0',
      schema_version: '0.1.1',
      project_id: 'clthulhu-abyss',
      source: 'DSH-Mismatch',
      submitted_at: '2026-12-04T15:20:00+08:00',
      operations: [
        {
          operation_id: 'op_id_mismatch',
          scope: 'database',
          collection: 'characters',
          target_id: 'char_canyue',
          op: 'modify',
          candidate_value: {
            id: 'char_wujiaoniao',
            display_name: '串改 ID',
          },
        },
      ],
    };
    const parsedMismatch = parseDshSubmission(
      JSON.stringify(mismatchProposal),
      baseProject,
      baseExport.fingerprint
    );
    assert.equal(parsedMismatch.ok, false, 'candidate_value.id != target_id must be rejected');
    assert.ok(
      parsedMismatch.errors.some((e) => e.includes('不一致')),
      `Expected ID mismatch error, got: ${parsedMismatch.errors.join('; ')}`
    );

    // 5d: Unapproved (rejected / pending) leaves official data untouched
    const parsedOk = parseDshSubmission(
      proposalFixtureText,
      baseProject,
      baseExport.fingerprint
    );
    assert.equal(parsedOk.ok, true);
    const rejectedPreview = previewAcceptedCommit(baseProject, [
      {
        ...parsedOk.batch!,
        items: [{ ...parsedOk.batch!.items[0], decision: 'rejected' }],
      },
    ]);
    assert.equal(rejectedPreview.safeToCommit, false);
    assert.equal(deepEqualJson(rejectedPreview.mergedProject, baseProject), true);
  });

  // 6. Regression test: Existing .abyss (non-contract) DSH proposal behavior remains unchanged
  test('Regression: Non-contract .abyss v2.0.0 DSH proposal behavior remains unchanged', () => {
    const abyssProj = createDefaultWorkbenchProject();
    const seedMon = {
      id: 'MON-001',
      name: '深潜幼体',
      category: 'minion' as const,
      model_id: 'slime',
      hp: 30,
      atk: 8,
      def: 2,
      draft_status: 'confirmed' as const,
    };
    abyssProj.databases.monsters.push(seedMon);
    const abyssExport = exportWorkbenchProject(abyssProj);
    const firstFloor = abyssProj.map.floors[0];
    assert.ok(firstFloor);

    const abyssProposal = {
      package_type: 'cthulhu_abyss_dsh_proposal',
      proposal_version: '1.0.0',
      schema_version: abyssProj.schema_version,
      project_id: abyssProj.meta.project_id,
      base_fingerprint: abyssExport.fingerprint,
      source: 'DSH-Legacy-Abyss',
      submitted_at: '2026-12-04T15:30:00+08:00',
      operations: [
        {
          operation_id: 'op_abyss_mon',
          scope: 'database',
          collection: 'monsters',
          target_id: seedMon.id,
          op: 'modify',
          original_value: seedMon,
          candidate_value: {
            ...seedMon,
            notes: '常规 .abyss 备注更新',
          },
          reason: '验证既有非契约提案行为不变',
        },
        {
          operation_id: 'op_abyss_floor',
          scope: 'floor',
          target_id: firstFloor.floor_id,
          op: 'modify',
          original_value: firstFloor,
          candidate_value: {
            ...firstFloor,
            floor_name: '第 1 层（常规 .abyss 改名）',
          },
          reason: '验证既有非契约 .abyss 楼层修改不受 P3 CA floors 拦截影响',
        },
      ],
    };

    const parsed = parseDshSubmission(
      JSON.stringify(abyssProposal),
      abyssProj,
      abyssExport.fingerprint
    );
    assert.equal(parsed.ok, true, `Parse errors: ${parsed.errors.join('; ')}`);
    assert.equal(parsed.batch?.is_ca_contract, undefined);
    assert.equal(parsed.batch?.items.length, 2);

    const monItem = parsed.batch!.items[0];
    const ev = evaluateDshCandidateItem(monItem, abyssProj);
    assert.equal(ev.staleConflict, false);
    const notesDiff = ev.fieldDiffs.find((d) => d.key === 'notes');
    assert.ok(notesDiff);
    assert.equal(notesDiff.contractKey, undefined, 'Non-contract .abyss diff should not attach contractKey');
  });

  // 7. UI & README verification for required explicit copy
  test('UI and README explicitly document mapping notices and floors import guidance', () => {
    const viewSrc = readJsonText('src/components/DshCollaborationView.tsx');
    const readmeSrc = readJsonText('README.md');
    assert.ok(viewSrc.includes('已按契约域映射'), 'UI must include 已按契约域映射');
    assert.ok(viewSrc.includes('楼层变更请用整份工程导入'), 'UI must include 楼层变更请用整份工程导入');
    assert.ok(readmeSrc.includes('楼层变更请用整份工程导入'), 'README must include 楼层变更请用整份工程导入');
  });

  console.log(`\nAll ${passed} CA-DSH collaboration tests passed!`);
}

runTests();
