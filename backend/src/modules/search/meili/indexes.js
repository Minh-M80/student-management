const { getMeiliClient } = require('./client');

const defaultRankingRules = [
  'words',
  'typo',
  'proximity',
  'attributeRank',
  'sort',
  'wordPosition',
  'exactness',
];

const indexDefinitions = {
  products: {
    primaryKey: 'ProductID',
    settings: {
      searchableAttributes: ['ProductName', 'ProductType', 'Description', 'ProductCode'],
      filterableAttributes: ['ProductType', 'Price', 'Quantity', 'Unit'],
      sortableAttributes: ['Price', 'Quantity', 'CreateDate', 'ProductName'],
      displayedAttributes: [
        'ProductID',
        'ProductName',
        'PathImage',
        'ProductType',
        'Quantity',
        'Unit',
        'Price',
        'Description',
        'CreateDate',
        'UpdateDate',
        'ProductCode',
      ],
      typoTolerance: {
        enabled: true,
        minWordSizeForTypos: { oneTypo: 4, twoTypos: 8 },
      },
      synonyms: {
        usb: ['ổ cứng usb', 'usb flash'],
        laptop: ['máy tính xách tay', 'notebook'],
        bút: ['viết', 'cây viết'],
        'bút bi': ['viết bi', 'bút viết bi'],
        vở: ['tập', 'tập học'],
        sách: ['giáo trình', 'sách học'],
        'máy tính': ['máy tính khoa học', 'calculator'],
        chuột: ['chuột máy tính', 'mouse'],
        'bàn phím': ['keyboard'],
        'tai nghe': ['headphone', 'headset'],
        balo: ['ba lô', 'ba lô laptop'],
        'sổ tay': ['sổ ghi chú'],
        'áo đồng phục': ['đồng phục', 'áo polo'],
        'áo khoác': ['áo gió', 'jacket'],
      },
      stopWords: ['và', 'của', 'là', 'cho', 'các'],
      rankingRules: defaultRankingRules,
    },
  },
  students: {
    primaryKey: 'id',
    settings: {
      searchableAttributes: ['studentCode', 'fullName', 'email', 'className'],
      filterableAttributes: ['classCode', 'status', 'userId'],
      displayedAttributes: ['id', 'studentCode', 'fullName', 'email', 'classCode', 'className', 'status'],
    },
  },
  courses: {
    primaryKey: 'id',
    settings: {
      searchableAttributes: ['courseCode', 'courseName', 'description', 'teacherName'],
      filterableAttributes: ['credits'],
      displayedAttributes: ['id', 'courseCode', 'courseName', 'description', 'teacherName', 'credits'],
    },
  },
  teachers: {
    primaryKey: 'id',
    settings: {
      searchableAttributes: ['teacherCode', 'fullName', 'department', 'specialization', 'degree'],
      filterableAttributes: ['userId'],
      displayedAttributes: ['id', 'teacherCode', 'fullName', 'department', 'degree', 'specialization'],
    },
  },
  users: {
    primaryKey: 'id',
    settings: {
      searchableAttributes: ['username', 'fullName', 'email'],
      displayedAttributes: ['id', 'username', 'fullName', 'email', 'status'],
    },
  },
  classes: {
    primaryKey: 'id',
    settings: {
      searchableAttributes: ['classCode', 'className', 'schoolYear'],
      filterableAttributes: ['ownerUserId'],
      displayedAttributes: ['id', 'classCode', 'className', 'schoolYear'],
    },
  },
};

function assertTaskSucceeded(task, operation) {
  if (task?.status === 'succeeded') return;

  const reason = task?.error?.message || task?.error?.code || task?.status || 'unknown task status';
  throw new Error(`Meilisearch failed to ${operation}: ${reason}`);
}

async function waitForTask(taskPromise, operation) {
  const task = await taskPromise.waitTask();
  assertTaskSucceeded(task, operation);
}

async function applySettings() {
  const client = await getMeiliClient();
  const { results: existingIndexes = [] } = await client.getIndexes({ limit: 1000 });
  const existingByUid = new Map(existingIndexes.map((index) => [index.uid, index]));
  const appliedIndexes = [];

  for (const [uid, definition] of Object.entries(indexDefinitions)) {
    const existing = existingByUid.get(uid);

    if (!existing) {
      await waitForTask(
        client.createIndex(uid, { primaryKey: definition.primaryKey }),
        `create index "${uid}"`,
      );
    } else if (existing.primaryKey && existing.primaryKey !== definition.primaryKey) {
      throw new Error(
        `Index "${uid}" uses primary key "${existing.primaryKey}"; expected "${definition.primaryKey}".`,
      );
    } else if (!existing.primaryKey) {
      await waitForTask(
        client.updateIndex(uid, { primaryKey: definition.primaryKey }),
        `set primary key for index "${uid}"`,
      );
    }

    await waitForTask(
      client.index(uid).updateSettings(definition.settings),
      `apply settings for index "${uid}"`,
    );
    appliedIndexes.push(uid);
  }

  return appliedIndexes;
}

module.exports = {
  applySettings,
  indexDefinitions,
};
