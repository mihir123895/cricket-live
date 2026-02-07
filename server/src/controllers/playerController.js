const Player = require('../models/Player');
const Tournament = require('../models/Tournament');
const Team = require('../models/Team');
const { asyncHandler } = require('../middleware/errorHandler');
const { deleteImage, getPublicIdFromUrl } = require('../config/cloudinary');
const csv = require('csv-parser');
const { Readable } = require('stream');

// @desc    Get players by tournament
// @route   GET /api/players/tournament/:tournamentId
// @access  Public
exports.getPlayersByTournament = asyncHandler(async (req, res) => {
  const { 
    status, 
    role, 
    category, 
    team, 
    search,
    page = 1, 
    limit = 50,
    sortBy = 'name',
    sortOrder = 'asc'
  } = req.query;

  const query = { tournament: req.params.tournamentId };

  if (status) query.status = status;
  if (role) query.role = role;
  if (category) query.category = category;
  if (team) query.team = team === 'null' ? null : team;
  
  if (search) {
    query.name = { $regex: search, $options: 'i' };
  }

  const skip = (parseInt(page) - 1) * parseInt(limit);
  const sortOptions = {};
  sortOptions[sortBy] = sortOrder === 'desc' ? -1 : 1;

  const players = await Player.find(query)
    .populate('team', 'name shortName logo')
    .skip(skip)
    .limit(parseInt(limit))
    .sort(sortOptions);

  const total = await Player.countDocuments(query);

  // Get counts by status
  const statusCounts = await Player.aggregate([
    { $match: { tournament: require('mongoose').Types.ObjectId.createFromHexString(req.params.tournamentId) } },
    { $group: { _id: '$status', count: { $sum: 1 } } }
  ]);

  res.json({
    success: true,
    data: players,
    pagination: {
      page: parseInt(page),
      limit: parseInt(limit),
      total,
      pages: Math.ceil(total / parseInt(limit))
    },
    statusCounts: statusCounts.reduce((acc, curr) => {
      acc[curr._id] = curr.count;
      return acc;
    }, {})
  });
});

// @desc    Get single player
// @route   GET /api/players/:id
// @access  Public
exports.getPlayer = asyncHandler(async (req, res) => {
  const player = await Player.findById(req.params.id)
    .populate('tournament', 'name season')
    .populate('team', 'name shortName logo primaryColor');

  if (!player) {
    return res.status(404).json({
      success: false,
      error: 'Player not found'
    });
  }

  res.json({
    success: true,
    data: player
  });
});

// @desc    Get player detailed stats
// @route   GET /api/players/:id/stats
// @access  Public
exports.getPlayerStats = asyncHandler(async (req, res) => {
  const player = await Player.findById(req.params.id)
    .populate('team', 'name shortName logo');

  if (!player) {
    return res.status(404).json({
      success: false,
      error: 'Player not found'
    });
  }

  // Recalculate stats
  player.calculateStats();

  res.json({
    success: true,
    data: {
      player: {
        id: player._id,
        name: player.name,
        photo: player.photo,
        role: player.role,
        team: player.team
      },
      stats: player.stats
    }
  });
});

// @desc    Create player
// @route   POST /api/players
// @access  Private/Admin
exports.createPlayer = asyncHandler(async (req, res) => {
  const { tournament: tournamentId } = req.body;

  // Check tournament exists
  const tournament = await Tournament.findById(tournamentId);
  if (!tournament) {
    return res.status(404).json({
      success: false,
      error: 'Tournament not found'
    });
  }

  // Check if players are locked
  if (tournament.locks.playersLocked) {
    return res.status(400).json({
      success: false,
      error: 'Players are locked for this tournament'
    });
  }

  // Set default base price based on category if not provided
  if (!req.body.basePrice && req.body.category) {
    req.body.basePrice = tournament.auctionConfig.basePriceCategories[req.body.category];
  }

  const player = await Player.create(req.body);

  res.status(201).json({
    success: true,
    data: player
  });
});

// @desc    Update player
// @route   PUT /api/players/:id
// @access  Private/Admin
exports.updatePlayer = asyncHandler(async (req, res) => {
  let player = await Player.findById(req.params.id);

  if (!player) {
    return res.status(404).json({
      success: false,
      error: 'Player not found'
    });
  }

  // Check tournament lock
  const tournament = await Tournament.findById(player.tournament);
  if (tournament && tournament.locks.playersLocked && player.status !== 'available') {
    return res.status(400).json({
      success: false,
      error: 'Cannot update player after auction'
    });
  }

  // Prevent certain field updates after sold
  if (player.status === 'sold') {
    delete req.body.basePrice;
    delete req.body.category;
    delete req.body.team;
    delete req.body.soldPrice;
    delete req.body.status;
  }

  player = await Player.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true
  });

  res.json({
    success: true,
    data: player
  });
});

// @desc    Delete player
// @route   DELETE /api/players/:id
// @access  Private/Admin
exports.deletePlayer = asyncHandler(async (req, res) => {
  const player = await Player.findById(req.params.id);

  if (!player) {
    return res.status(404).json({
      success: false,
      error: 'Player not found'
    });
  }

  // Check if player is sold
  if (player.status === 'sold') {
    return res.status(400).json({
      success: false,
      error: 'Cannot delete a sold player'
    });
  }

  // Delete photo from Cloudinary
  if (player.photo) {
    const publicId = getPublicIdFromUrl(player.photo);
    await deleteImage(publicId);
  }

  await player.deleteOne();

  res.json({
    success: true,
    message: 'Player deleted successfully'
  });
});

// @desc    Bulk upload players from CSV
// @route   POST /api/players/bulk-upload/:tournamentId
// @access  Private/Admin
exports.bulkUpload = asyncHandler(async (req, res) => {
  const tournament = await Tournament.findById(req.params.tournamentId);

  if (!tournament) {
    return res.status(404).json({
      success: false,
      error: 'Tournament not found'
    });
  }

  if (tournament.locks.playersLocked) {
    return res.status(400).json({
      success: false,
      error: 'Players are locked for this tournament'
    });
  }

  if (!req.file) {
    return res.status(400).json({
      success: false,
      error: 'Please upload a CSV file'
    });
  }

  const results = [];
  const errors = [];

  // Parse CSV from buffer
  const stream = Readable.from(req.file.buffer.toString());
  
  await new Promise((resolve, reject) => {
    stream
      .pipe(csv())
      .on('data', (row) => {
        results.push(row);
      })
      .on('end', resolve)
      .on('error', reject);
  });

  // Process each row
  const created = [];
  const skipped = [];

  for (let i = 0; i < results.length; i++) {
    const row = results[i];
    try {
      // Map CSV columns to player fields
      const playerData = {
        name: row.name || row.Name,
        tournament: tournament._id,
        role: (row.role || row.Role || 'BAT').toUpperCase(),
        category: (row.category || row.Category || 'C').toUpperCase(),
        basePrice: parseInt(row.basePrice || row.base_price || row['Base Price']) || 
                   tournament.auctionConfig.basePriceCategories[row.category?.toUpperCase() || 'C'],
        battingStyle: row.battingStyle || row.batting_style || 'right_hand',
        bowlingStyle: row.bowlingStyle || row.bowling_style || 'none',
        age: parseInt(row.age || row.Age) || undefined,
        phone: row.phone || row.Phone,
        email: row.email || row.Email
      };

      // Validate required fields
      if (!playerData.name) {
        skipped.push({ row: i + 1, reason: 'Name is required' });
        continue;
      }

      if (!['BAT', 'BOWL', 'AR', 'WK'].includes(playerData.role)) {
        skipped.push({ row: i + 1, reason: `Invalid role: ${playerData.role}` });
        continue;
      }

      const player = await Player.create(playerData);
      created.push(player);
    } catch (error) {
      skipped.push({ row: i + 1, reason: error.message });
    }
  }

  res.json({
    success: true,
    data: {
      total: results.length,
      created: created.length,
      skipped: skipped.length,
      errors: skipped
    }
  });
});

// @desc    Upload player photo
// @route   POST /api/players/:id/photo
// @access  Private/Admin
exports.uploadPhoto = asyncHandler(async (req, res) => {
  const player = await Player.findById(req.params.id);

  if (!player) {
    return res.status(404).json({
      success: false,
      error: 'Player not found'
    });
  }

  if (!req.file) {
    return res.status(400).json({
      success: false,
      error: 'Please upload a file'
    });
  }

  // Delete old photo if exists
  if (player.photo) {
    const publicId = getPublicIdFromUrl(player.photo);
    await deleteImage(publicId);
  }

  player.photo = req.file.path;
  await player.save();

  res.json({
    success: true,
    data: { photo: player.photo }
  });
});

// @desc    Update player status
// @route   PUT /api/players/:id/status
// @access  Private/Admin or Auctioneer
exports.updateStatus = asyncHandler(async (req, res) => {
  const { status, teamId, soldPrice } = req.body;
  const player = await Player.findById(req.params.id);

  if (!player) {
    return res.status(404).json({
      success: false,
      error: 'Player not found'
    });
  }

  const validStatuses = ['available', 'sold', 'unsold', 'reserve'];
  if (!validStatuses.includes(status)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid status'
    });
  }

  // If marking as sold, require team and price
  if (status === 'sold') {
    if (!teamId || !soldPrice) {
      return res.status(400).json({
        success: false,
        error: 'Team and sold price are required when marking as sold'
      });
    }

    const team = await Team.findById(teamId);
    if (!team) {
      return res.status(404).json({
        success: false,
        error: 'Team not found'
      });
    }

    player.team = teamId;
    player.soldPrice = soldPrice;
  }

  // If changing from sold to something else, remove from team
  if (player.status === 'sold' && status !== 'sold') {
    // Refund to team
    if (player.team) {
      const team = await Team.findById(player.team);
      if (team) {
        team.budget.spent -= player.soldPrice || 0;
        team.squad = team.squad.filter(
          s => s.player.toString() !== player._id.toString()
        );
        await team.save();
      }
    }
    player.team = null;
    player.soldPrice = null;
  }

  player.status = status;
  await player.save();

  res.json({
    success: true,
    data: player
  });
});
