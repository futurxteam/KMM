import Course from '../models/Course.js';

/**
 * Safely assigns deterministic positive sortOrder values to any courses that
 * do not yet have a valid sortOrder (> 0). Never overwrites existing configured
 * positions and is safe to run on startup or repeatedly.
 */
export const ensureCourseSortOrder = async () => {
  const uninitialized = await Course.find({
    $or: [{ sortOrder: { $exists: false } }, { sortOrder: null }, { sortOrder: { $lte: 0 } }],
  })
    .sort({ createdAt: 1, _id: 1 })
    .select('_id')
    .lean();

  if (!uninitialized.length) return 0;

  const maxDoc = await Course.findOne({ sortOrder: { $gt: 0 } })
    .sort({ sortOrder: -1 })
    .select('sortOrder')
    .lean();

  let nextOrder = maxDoc?.sortOrder ? maxDoc.sortOrder : 0;

  const ops = uninitialized.map((c) => {
    nextOrder += 1;
    return {
      updateOne: {
        filter: { _id: c._id },
        update: { $set: { sortOrder: nextOrder } },
      },
    };
  });

  await Course.bulkWrite(ops);
  return ops.length;
};
