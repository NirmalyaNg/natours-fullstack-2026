const Tour = require('../models/tourModel');
const AppError = require('../utils/appError');
const { getAll, createOne, updateOne, deleteOne, getOne } = require('./handlerFactory');
const multer = require('multer');
const sharp = require('sharp');

// We create a multer storage (either memoryStorage / diskStorage)
const multerStorage = multer.memoryStorage();

// We create a multer filter (to validate if the incoming file is an image or not)
const multerFilter = (req, file, cb) => {
  if (file.mimetype.startsWith('image/')) {
    cb(null, true);
  } else {
    cb(new AppError('File is not an image', 400), false);
  }
};

// We create a multer object with configurations (storage, filter)
const upload = multer({ storage: multerStorage, fileFilter: multerFilter });

// This is the middleware that will actually handle the image upload
exports.uploadTourImages = upload.fields([
  { name: 'imageCover', maxCount: 1 },
  { name: 'images', maxCount: 3 },
]);

// Middleware to process the files in buffer
exports.resizeTourImages = async (req, res, next) => {
  // Process the cover image
  if (req.files.imageCover) {
    const imageCoverFileName = `tour-${req.params.id}-${Date.now()}-cover.jpeg`;
    await sharp(req.files.imageCover[0].buffer)
      .resize(2000, 1333)
      .toFormat('jpeg')
      .jpeg({ quality: 90 })
      .toFile(`public/images/tours/${imageCoverFileName}`);

    // We need to add this attribute in req.body since in the route handler the data inside req.body will be used
    // to update the tour document and save it in the database
    req.body.imageCover = imageCoverFileName;
  }

  // Process the tour images
  if (req.files.images) {
    req.body.images = [];
    const promises = req.files.images.map((image, index) => {
      const imageFileName = `tour-${req.params.id}-${Date.now()}-${index + 1}.jpeg`;
      req.body.images.push(imageFileName);
      return sharp(image.buffer)
        .resize(2000, 1333)
        .toFormat('jpeg')
        .jpeg({ quality: 90 })
        .toFile(`public/images/tours/${imageFileName}`);
    });
    await Promise.all(promises);
  }
  next();
};

exports.top5Cheap = function (req, res, next) {
  req.queryDefaults = {
    sort: '-ratingsAverage,price',
    limit: '5',
    page: '1',
  };
  next();
};

exports.getTourStats = async function (req, res, next) {
  const stats = await Tour.aggregate([
    {
      $match: {
        ratingsAverage: {
          $gte: 4.5,
        },
      },
    },
    {
      $group: {
        _id: null,
        numTours: {
          $sum: 1,
        },
        avgPrice: {
          $avg: '$price',
        },
        minPrice: {
          $min: '$price',
        },
        maxPrice: {
          $max: '$price',
        },
        avgRating: {
          $avg: '$ratingsAverage',
        },
        totalRatings: {
          $sum: '$ratingsQuantity',
        },
      },
    },
    {
      $addFields: {
        avgPrice: { $round: ['$avgPrice', 2] },
        avgRating: { $round: ['$avgRating', 2] },
      },
    },
    {
      $project: {
        _id: 0,
      },
    },
  ]);
  res.status(200).json({
    status: 'success',
    data: {
      stats,
    },
  });
};

exports.getMonthlyTourPlan = async function (req, res, next) {
  const year = Number(req.params.year);
  if (!Number.isInteger(year)) {
    return next(new AppError('Please provide a valid year', 400));
  }
  const plan = await Tour.aggregate([
    {
      $unwind: '$startDates',
    },
    {
      $match: {
        startDates: {
          $gte: new Date(Date.UTC(year, 0, 1)),
          $lt: new Date(Date.UTC(year + 1, 0, 1)),
        },
      },
    },
    {
      $group: {
        _id: { $month: '$startDates' },
        numTourStarts: { $sum: 1 },
        tours: {
          $push: '$name',
        },
      },
    },
    {
      $addFields: {
        month: '$_id',
      },
    },
    {
      $project: {
        _id: 0,
      },
    },
    {
      $sort: {
        numTourStarts: -1,
        month: 1,
      },
    },
  ]);
  res.status(200).json({
    status: 'success',
    data: {
      plan,
    },
  });
};

exports.getToursWithin = async function (req, res, next) {
  const { distance, latlong, unit } = req.params;

  if (!distance || !latlong) {
    return next(new AppError('Distance and latitude/longitude are required', 400));
  }

  const [latitude, longitude] = latlong.split(',');
  const radius = unit === 'mi' ? +distance / 3959 : +distance / 6379;
  const tours = await Tour.find({
    startLocation: {
      $geoWithin: {
        $centerSphere: [[+longitude, +latitude], radius],
      },
    },
  });

  res.status(200).json({
    status: 'success',
    results: tours.length,
    data: {
      tours,
    },
  });
};

exports.getTourDistances = async function (req, res, next) {
  const { latlong, unit } = req.params;
  if (!latlong) {
    return next(new AppError('Distance and latitude/longitude are required', 400));
  }

  const [latitude, longitude] = latlong.split(',');
  const distances = await Tour.aggregate([
    {
      $geoNear: {
        near: {
          type: 'Point',
          coordinates: [+longitude, +latitude],
        },
        distanceField: 'distance',
        distanceMultiplier: unit === 'mi' ? 0.000621371 : 0.001,
      },
    },
    {
      $project: {
        distance: 1,
        name: 1,
      },
    },
  ]);
  res.status(200).json({
    status: 'success',
    data: {
      distances,
    },
  });
};

exports.getAllTours = getAll(Tour);
exports.createTour = createOne(Tour);
exports.updateTour = updateOne(Tour);
exports.deleteTour = deleteOne(Tour);
exports.getTour = getOne(Tour, [{ path: 'reviews' }]);
