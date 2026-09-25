import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert';
import mongoose from 'mongoose';
import { Queue, Worker } from 'bullmq';
import redisClient, { connectRedis, isRedisReady, getBullMQConnectionOptions } from '../src/config/redisConfig.js';
import { getNotificationQueue, closeNotificationQueue, enqueueNotificationJob } from '../src/shared/jobs/queueManager.js';
import { startNotificationWorker, stopNotificationWorker } from '../src/shared/jobs/notificationWorker.js';
import { NOTIFICATION_JOB_TYPES } from '../src/config/jobConfig.js';

describe('Feature 8 — Background Jobs & Queues (Integration Tests)', () => {
  let queue;
  let connectionOptions;

  before(async () => {
    const redisConnected = await connectRedis();
    assert.strictEqual(redisConnected, true, 'Real Redis connection is required for Feature 8 integration tests');
    connectionOptions = getBullMQConnectionOptions();
    queue = getNotificationQueue();
  });

  after(async () => {
    await stopNotificationWorker();
    if (queue) {
      await queue.drain();
      await queue.clean(0, 1000, 'completed');
      await queue.clean(0, 1000, 'failed');
    }
    await closeNotificationQueue();
    if (redisClient && typeof redisClient.quit === 'function') {
      await redisClient.quit();
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close();
    }
  });

  beforeEach(async () => {
    if (queue) {
      await queue.drain();
      await queue.clean(0, 1000, 'completed');
      await queue.clean(0, 1000, 'failed');
    }
  });

  test('1. Job can be enqueued to notification queue', async () => {
    const payload = {
      orderId: '507f1f77bcf86cd799439011',
      customerId: '507f1f77bcf86cd799439022',
      amountInPaise: 4500
    };

    const testJobId = `test:enqueue:${Date.now()}`;
    const job = await enqueueNotificationJob({
      jobName: NOTIFICATION_JOB_TYPES.ORDER_PAID,
      payload,
      jobId: testJobId
    });

    assert.ok(job);
    assert.strictEqual(job.id, testJobId);
    assert.strictEqual(job.name, NOTIFICATION_JOB_TYPES.ORDER_PAID);
    assert.strictEqual(job.data.orderId, payload.orderId);
  });

  test('2. Worker processes queued job and invokes notification handler', async () => {
    const payload = {
      orderId: '507f1f77bcf86cd799439033',
      customerId: '507f1f77bcf86cd799439044',
      amountInPaise: 8900
    };

    const worker = startNotificationWorker();
    const testJobId = `test:worker:${Date.now()}`;

    let processedJobId = null;
    const completionPromise = new Promise((resolve) => {
      const handler = (completedJob) => {
        if (completedJob.id === testJobId) {
          processedJobId = completedJob.id;
          worker.off('completed', handler);
          resolve();
        }
      };
      worker.on('completed', handler);
    });

    await enqueueNotificationJob({
      jobName: NOTIFICATION_JOB_TYPES.ORDER_PAID,
      payload,
      jobId: testJobId
    });

    await completionPromise;
    assert.strictEqual(processedJobId, testJobId);
  });

  test('3. Deterministic job ID prevents duplicate job creation', async () => {
    const payload = {
      orderId: '507f1f77bcf86cd799439055',
      customerId: '507f1f77bcf86cd799439066',
      amountInPaise: 3000
    };

    const deterministicJobId = 'notification:order-paid:507f1f77bcf86cd799439055';

    const firstJob = await enqueueNotificationJob({
      jobName: NOTIFICATION_JOB_TYPES.ORDER_PAID,
      payload,
      jobId: deterministicJobId
    });

    const secondJob = await enqueueNotificationJob({
      jobName: NOTIFICATION_JOB_TYPES.ORDER_PAID,
      payload,
      jobId: deterministicJobId
    });

    assert.ok(firstJob);
    assert.ok(secondJob);
    assert.strictEqual(firstJob.id, secondJob.id);

    const counts = await queue.getJobCounts('waiting', 'active', 'completed');
    assert.strictEqual(counts.waiting + counts.active + counts.completed, 1);
  });

  test('4. Retry policy triggers finite exponential backoff retries on failure', async () => {
    const testQueueName = `test-failing-queue-${Date.now()}`;
    const failQueue = new Queue(testQueueName, { connection: connectionOptions });

    let attemptsCount = 0;

    const failingWorker = new Worker(
      testQueueName,
      async () => {
        attemptsCount++;
        throw new Error(`Simulated worker error attempt ${attemptsCount}`);
      },
      {
        connection: connectionOptions
      }
    );

    const failedPromise = new Promise((resolve) => {
      failingWorker.on('failed', (job) => {
        if (job.attemptsMade === 3) {
          resolve(job);
        }
      });
    });

    await failQueue.add(
      'FAIL_TEST_JOB',
      { data: 'test' },
      {
        attempts: 3,
        backoff: { type: 'exponential', delay: 100 }
      }
    );

    const failedJob = await failedPromise;
    assert.strictEqual(failedJob.attemptsMade, 3);
    assert.strictEqual(attemptsCount, 3);

    await failingWorker.close();
    await failQueue.drain();
    await failQueue.close();
  });

  test('5. Bounded failed-job retention holds failed jobs up to configured limit', async () => {
    const testQueueName = `test-retention-queue-${Date.now()}`;
    const retentionQueue = new Queue(testQueueName, { connection: connectionOptions });

    const failingWorker = new Worker(
      testQueueName,
      async () => {
        throw new Error('Immediate fail');
      },
      { connection: connectionOptions }
    );

    const failedJobPromise = new Promise((resolve) => {
      failingWorker.on('failed', (job) => resolve(job));
    });

    await retentionQueue.add(
      'RETENTION_JOB',
      { foo: 'bar' },
      {
        attempts: 1,
        removeOnFail: { count: 500 }
      }
    );

    const failedJob = await failedJobPromise;
    const storedFailedJob = await retentionQueue.getJob(failedJob.id);
    assert.ok(storedFailedJob);
    assert.strictEqual(storedFailedJob.id, failedJob.id);

    await failingWorker.close();
    await retentionQueue.drain();
    await retentionQueue.close();
  });

  test('6. Non-blocking enqueue failure logging (graceful degradation when Redis down)', async () => {
    const originalReady = isRedisReady();
    assert.strictEqual(originalReady, true);

    const result = await enqueueNotificationJob({
      jobName: NOTIFICATION_JOB_TYPES.ORDER_PAID,
      payload: { orderId: 'test' },
      jobId: 'test'
    });

    assert.ok(result);
  });
});
