import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { matchAPI, scoringAPI, playerAPI } from '../../services/api';
import { useSocket } from '../../context/SocketContext';
import { ChevronLeft, RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import PlayerCard from '../../components/PlayerCard';

const ScoringPanel = () => {
  const { matchId } = useParams();
  const [match, setMatch] = useState(null);
  const [players, setPlayers] = useState({ team1: [], team2: [] });
  const [loading, setLoading] = useState(true);
  const [setupMode, setSetupMode] = useState(false);
  const [setupData, setSetupData] = useState({ strikerId: '', nonStrikerId: '', bowlerId: '' });
  const { joinMatch, leaveMatch } = useSocket();
  const { on, off } = useSocket();
  const [anim, setAnim] = useState({ boundary: false, wicket: false, over: false });

  const handleSetStrike = async (strikerId, nonStrikerId) => {
    if (!strikerId || !nonStrikerId) { toast.error('Select both striker and non-striker'); return; }
    try { await scoringAPI.setStrike(matchId, strikerId, nonStrikerId); toast.success('Strike set'); fetchData(); }
    catch (e) { toast.error(e.response?.data?.error || 'Failed to set strike'); }
  };

  const handleStrikeChangeEvent = (data) => {
    setMatch(prev => ({ ...prev, ...{ currentStriker: data.striker, currentNonStriker: data.nonStriker } }));
  };

  useEffect(() => {
    fetchData();
    joinMatch(matchId);
    on('match:ball', handleSocketBall);
    on('match:wicket', handleSocketWicket);
    on('match:over_complete', handleSocketOver);
    on('match:bowler_change', handleBowlerChangeEvent);
    on('match:new_batsman', handleNewBatsmanEvent);
    on('match:best_batsman', handleBestBatsman);
    on('match:strike_change', handleStrikeChangeEvent);
    return () => leaveMatch(matchId);
  }, [matchId]);

  useEffect(() => {
    return () => {
      off('match:ball', handleSocketBall);
      off('match:wicket', handleSocketWicket);
      off('match:over_complete', handleSocketOver);
      off('match:bowler_change', handleBowlerChangeEvent);
      off('match:new_batsman', handleNewBatsmanEvent);
      off('match:best_batsman', handleBestBatsman);
    };
  }, []);

  const handleBestBatsman = (data) => {
    setMatch(prev => ({ ...prev, bestBatsman: data.bestBatsman, bestBatsmanOverride: data.override }));
  };

  const handleSetBest = async (playerId) => {
    if (!playerId) { toast.error('Select player'); return; }
    try { await scoringAPI.setBestBatsman(matchId, playerId); toast.success('Best batsman overridden'); fetchData(); }
    catch (e) { toast.error(e.response?.data?.error || 'Failed'); }
  };

  const handleClearBest = async () => {
    try { await scoringAPI.clearBestBatsman(matchId); toast.success('Override cleared'); fetchData(); }
    catch (e) { toast.error(e.response?.data?.error || 'Failed'); }
  };

  const fetchData = async () => {
    try {
      const matchRes = await matchAPI.getById(matchId);
      setMatch(matchRes.data.data);
      if (matchRes.data.data.playingXI?.team1?.length) {
        const [team1Res, team2Res] = await Promise.all([
          Promise.all(matchRes.data.data.playingXI.team1.map(p => playerAPI.getById(p._id || p))),
          Promise.all(matchRes.data.data.playingXI.team2.map(p => playerAPI.getById(p._id || p)))
        ]);
        setPlayers({
          team1: team1Res.map(r => r.data.data),
          team2: team2Res.map(r => r.data.data)
        });
      }
      const innings = matchRes.data.data.currentInnings === 1 ? matchRes.data.data.innings1 : matchRes.data.data.innings2;
      if (innings && !innings.batting?.length) setSetupMode(true);
    } catch (error) { toast.error('Failed to load match'); }
    finally { setLoading(false); }
  };

  const handleSetupInnings = async () => {
    if (!setupData.strikerId || !setupData.nonStrikerId || !setupData.bowlerId) {
      toast.error('Select all players'); return;
    }
    try {
      await scoringAPI.setupInnings(matchId, setupData);
      toast.success('Innings setup complete');
      setSetupMode(false);
      fetchData();
    } catch (error) { toast.error(error.response?.data?.error || 'Failed'); }
  };

  const handleBall = async (runs, extras = {}) => {
    try {
      await scoringAPI.recordBall(matchId, { runs, extras });
      fetchData();
    } catch (error) { toast.error(error.response?.data?.error || 'Failed'); }
  };

  const handleSocketBall = (data) => {
    // trigger boundary animation for 4/6
    if (data.ball?.isSix || data.ball?.isFour) {
      setAnim(a => ({ ...a, boundary: true }));
      setTimeout(() => setAnim(a => ({ ...a, boundary: false })), 900);
    }
    setMatch(prev => ({ ...prev, ...data }));
  };

  const handleSocketWicket = (data) => {
    setAnim(a => ({ ...a, wicket: true }));
    setTimeout(() => setAnim(a => ({ ...a, wicket: false })), 1000);
    setMatch(prev => ({ ...prev, ...data }));
  };

  const handleSocketOver = (data) => {
    setAnim(a => ({ ...a, over: true }));
    setTimeout(() => setAnim(a => ({ ...a, over: false })), 1200);
    setMatch(prev => ({ ...prev, ...data }));
  };

  const handleBowlerChangeEvent = (data) => {
    fetchData();
  };

  const handleNewBatsmanEvent = (data) => {
    fetchData();
  };

  const handleWicket = async (dismissalType) => {
    try {
      await scoringAPI.recordWicket(matchId, { dismissalType });
      toast.success('Wicket recorded');
      fetchData();
    } catch (error) { toast.error(error.response?.data?.error || 'Failed'); }
  };

  const handleChangeBowler = async (playerId) => {
    try { await scoringAPI.changeBowler(matchId, playerId); toast.success('Bowler changed'); fetchData(); }
    catch (error) { toast.error(error.response?.data?.error || 'Failed'); }
  };

  const handleNewBatsman = async (playerId, isOnStrike = true) => {
    try { await scoringAPI.newBatsman(matchId, playerId, isOnStrike); toast.success('New batsman added'); fetchData(); }
    catch (error) { toast.error(error.response?.data?.error || 'Failed'); }
  };

  const handleUndo = async () => {
    try { await scoringAPI.undo(matchId); toast.success('Undone'); fetchData(); }
    catch (error) { toast.error(error.response?.data?.error || 'Failed'); }
  };

  const handleEndInnings = async () => {
    if (!confirm('End this innings?')) return;
    try { await scoringAPI.endInnings(matchId); toast.success('Innings ended'); fetchData(); }
    catch (error) { toast.error(error.response?.data?.error || 'Failed'); }
  };

  if (loading) return <div className="flex items-center justify-center h-64"><div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary-600" /></div>;
  if (!match) return <div className="text-center py-16">Match not found</div>;

  const innings = match.currentInnings === 1 ? match.innings1 : match.innings2;
  const battingTeamPlayers = innings?.battingTeam?.toString() === match.team1?._id?.toString() ? players.team1 : players.team2;
  const bowlingTeamPlayers = innings?.bowlingTeam?.toString() === match.team1?._id?.toString() ? players.team1 : players.team2;

  return (
    <div>
      <Link to="/admin/matches" className="inline-flex items-center text-gray-600 hover:text-gray-900 mb-6"><ChevronLeft className="w-5 h-5 mr-1" />Back</Link>
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold">Live Scoring</h1>
          <p className="text-gray-600">Match {match.matchNumber}: {match.team1?.shortName} vs {match.team2?.shortName}</p>
        </div>
        <span className={`badge ${match.status === 'live' ? 'badge-success' : 'badge-gray'}`}>{match.status}</span>
      </div>

      {/* Score Display */}
      <div className="card p-6 mb-6 text-center">
        <p className="text-sm text-gray-500 mb-2">{match.currentInnings === 1 ? '1st' : '2nd'} Innings</p>
        <p className="text-5xl font-bold">{innings?.totalRuns || 0}/{innings?.totalWickets || 0}</p>
        <p className="text-xl text-gray-500">({innings?.totalOvers || 0}.{(innings?.totalBalls || 0) % 6} overs)</p>
        {match.target?.runs && <p className="text-green-600 mt-2">Target: {match.target.runs}</p>}
      </div>

      {setupMode ? (
        <div className="card p-6">
          <h3 className="font-semibold mb-4">Setup Innings</h3>
          <div className="grid md:grid-cols-3 gap-4">
            <div>
              <label className="label">Striker</label>
              <select className="input" value={setupData.strikerId} onChange={(e) => setSetupData({ ...setupData, strikerId: e.target.value })}>
                <option value="">Select</option>
                {battingTeamPlayers.map(p => <option key={p._id} value={p._id}>{p.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Non-Striker</label>
              <select className="input" value={setupData.nonStrikerId} onChange={(e) => setSetupData({ ...setupData, nonStrikerId: e.target.value })}>
                <option value="">Select</option>
                {battingTeamPlayers.filter(p => p._id !== setupData.strikerId).map(p => <option key={p._id} value={p._id}>{p.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Bowler</label>
              <select className="input" value={setupData.bowlerId} onChange={(e) => setSetupData({ ...setupData, bowlerId: e.target.value })}>
                <option value="">Select</option>
                {bowlingTeamPlayers.map(p => <option key={p._id} value={p._id}>{p.name}</option>)}
              </select>
            </div>
          </div>
          <button onClick={handleSetupInnings} className="btn btn-primary mt-4">Start Innings</button>
        </div>
      ) : (
        <div className="grid lg:grid-cols-2 gap-6">
          {/* Scoring Buttons */}
          <div className="card p-6">
            {anim.boundary && <div className="absolute left-1/2 transform -translate-x-1/2 -translate-y-8 anim-boundary pointer-events-none z-40"><div className="px-4 py-2 rounded-full bg-blue-600 text-white font-bold text-lg">BOUNDARY!</div></div>}
            {anim.wicket && <div className="absolute left-1/2 transform -translate-x-1/2 -translate-y-8 anim-wicket pointer-events-none z-40"><div className="px-4 py-2 rounded-full bg-red-600 text-white font-bold text-lg">WICKET!</div></div>}
            {anim.over && <div className="absolute right-6 top-6 anim-over rounded-lg p-2 bg-indigo-50/10 text-indigo-300">OVER</div>}
            <h3 className="font-semibold mb-4">Runs</h3>
            <div className="grid grid-cols-4 gap-2 mb-6">
              {[0, 1, 2, 3, 4, 5, 6].map(r => (
                <button key={r} onClick={() => handleBall(r)} className={`btn ${r === 4 ? 'btn-primary' : r === 6 ? 'btn-success' : 'btn-secondary'} text-xl py-4`}>{r}</button>
              ))}
            </div>

            <h3 className="font-semibold mb-4">Extras</h3>
            <div className="grid grid-cols-4 gap-2 mb-6">
              <button onClick={() => handleBall(0, { type: 'wide', runs: 1 })} className="btn btn-warning">WD</button>
              <button onClick={() => handleBall(0, { type: 'noball', runs: 1 })} className="btn btn-warning">NB</button>
              <button onClick={() => handleBall(0, { type: 'bye', runs: 1 })} className="btn btn-secondary">Bye</button>
              <button onClick={() => handleBall(0, { type: 'legbye', runs: 1 })} className="btn btn-secondary">LB</button>
            </div>

            <h3 className="font-semibold mb-4">Wickets</h3>
            <div className="grid grid-cols-3 gap-2 mb-6">
              <button onClick={() => handleWicket('bowled')} className="btn btn-danger">Bowled</button>
              <button onClick={() => handleWicket('caught')} className="btn btn-danger">Caught</button>
              <button onClick={() => handleWicket('lbw')} className="btn btn-danger">LBW</button>
              <button onClick={() => handleWicket('run_out')} className="btn btn-danger">Run Out</button>
              <button onClick={() => handleWicket('stumped')} className="btn btn-danger">Stumped</button>
              <button onClick={() => handleWicket('hit_wicket')} className="btn btn-danger">Hit Wkt</button>
            </div>

            <div className="flex gap-2">
              <button onClick={handleUndo} className="btn btn-secondary flex-1"><RotateCcw className="w-4 h-4 mr-2" />Undo</button>
              <button onClick={handleEndInnings} className="btn btn-warning flex-1">End Innings</button>
            </div>
          </div>

          {/* Batsmen & Bowler */}
          <div className="space-y-4">
            <div className="card p-6 bg-gradient-to-b from-gray-50 to-white">
              <h3 className="text-2xl font-bold mb-6 text-gray-800">Batting Lineup</h3>
              <div className="grid grid-cols-1 gap-6 mb-6">
                {innings?.batting?.filter(b => b.isBatting).map(bat => (
                  <div 
                    key={bat.player?._id || bat.player}
                    className={`relative rounded-2xl border-3 transition-all shadow-lg overflow-hidden ${
                      match?.bestBatsman?.player?._id?.toString() === (bat.player?._id || bat.player)?.toString() 
                        ? 'border-yellow-400 bg-gradient-to-r from-yellow-50 to-yellow-100 ring-2 ring-yellow-300' 
                        : bat.isOnStrike ? 'border-green-400 bg-gradient-to-r from-green-50 to-white ring-2 ring-green-400'
                        : 'border-gray-300 bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-6 p-5">
                      {/* Large Player Photo */}
                      <div className="relative flex-shrink-0">
                        <div className={`absolute inset-0 rounded-lg opacity-30 blur-lg ${bat.isOnStrike ? 'bg-green-500' : match?.bestBatsman?.player?._id?.toString() === (bat.player?._id || bat.player)?.toString() ? 'bg-yellow-500' : 'bg-gray-300'}`}></div>
                        {bat.player?.photo ? (
                          <img src={bat.player.photo} alt={bat.player.name} className="relative w-24 h-24 rounded-lg object-cover border-3 border-gray-800 shadow-lg" />
                        ) : (
                          <div className="relative w-24 h-24 rounded-lg bg-gradient-to-br from-gray-300 to-gray-500 flex items-center justify-center text-3xl font-bold text-white border-3 border-gray-800" />
                        )}
                      </div>

                      {/* Player Info */}
                      <div className="flex-1">
                        <h4 className="text-2xl font-black text-gray-800 mb-1">{bat.player?.name || 'Batsman'}</h4>
                        <p className="text-sm font-semibold text-gray-600 mb-3">{bat.player?.role}</p>
                        
                        {/* Stats Row */}
                        <div className="flex items-baseline gap-6">
                          <div className="text-center">
                            <div className="text-4xl font-black text-blue-600">{bat.runs}</div>
                            <div className="text-xs font-bold text-gray-600 uppercase tracking-wide">Runs</div>
                          </div>
                          <div className="text-center">
                            <div className="text-3xl font-bold text-purple-600">{bat.balls}</div>
                            <div className="text-xs font-bold text-gray-600 uppercase tracking-wide">Balls</div>
                          </div>
                          {bat.runs > 0 && (
                            <div className="text-center">
                              <div className="text-2xl font-bold text-green-600">{((bat.runs / bat.balls) * 100).toFixed(0)}%</div>
                              <div className="text-xs font-bold text-gray-600 uppercase tracking-wide">SR</div>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Status Badges */}
                      <div className="flex flex-col items-end gap-2">
                        {bat.isOnStrike && (
                          <span className="bg-green-500 text-white px-4 py-2 rounded-full font-bold text-sm shadow-lg animate-pulse">
                            🎯 ON STRIKE
                          </span>
                        )}
                        {match?.bestBatsman?.player?._id?.toString() === (bat.player?._id || bat.player)?.toString() && (
                          <span className="bg-yellow-500 text-gray-900 px-4 py-2 rounded-full font-bold text-sm shadow-lg">
                            ⭐ TOP SCORER
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-4 border-t pt-6">
                <div className="bg-blue-50 rounded-xl p-4 border-2 border-blue-200">
                  <label className="label font-bold text-blue-900 mb-3">Add New Batsman</label>
                  <select className="input border-blue-300 bg-white" onChange={(e) => e.target.value && handleNewBatsman(e.target.value, true)}>
                    <option value="">Select player to bat</option>
                    {battingTeamPlayers.map(p => <option key={p._id} value={p._id}>{p.name}</option>)}
                  </select>
                </div>

                <div className="bg-purple-50 rounded-xl p-4 border-2 border-purple-200">
                  <label className="label font-bold text-purple-900 mb-3">Update Strike (Rotation)</label>
                  <div className="grid grid-cols-2 gap-3 mb-3">
                    <select className="input border-purple-300 bg-white" id="selectStriker">
                      <option value="">Striker →</option>
                      {innings?.batting?.filter(b => b.isBatting).map(b => (
                        <option key={b.player?._id || b.player} value={b.player?._id || b.player}>{b.player?.name || 'Player'}</option>
                      ))}
                    </select>
                    <select className="input border-purple-300 bg-white" id="selectNonStriker">
                      <option value="">← Non-Striker</option>
                      {innings?.batting?.filter(b => b.isBatting).map(b => (
                        <option key={b.player?._id || b.player} value={b.player?._id || b.player}>{b.player?.name || 'Player'}</option>
                      ))}
                    </select>
                  </div>
                  <button className="btn btn-primary w-full font-bold" onClick={() => handleSetStrike(document.getElementById('selectStriker').value, document.getElementById('selectNonStriker').value)}>🔄 Rotate Strike</button>
                </div>

                <div className="bg-amber-50 rounded-xl p-4 border-2 border-amber-200">
                  <label className="label font-bold text-amber-900 mb-3">Best Batsman (Auto / Override)</label>
                  <div className="flex gap-2 mb-3">
                    <select className="input flex-1 border-amber-300 bg-white" id="bestSelector">
                      <option value="">Select player</option>
                      {innings?.batting?.filter(b => b.isBatting).map(b => (
                        <option key={b.player?._id || b.player} value={b.player?._id || b.player}>{b.player?.name || 'Player'}</option>
                      ))}
                    </select>
                    <button className="btn btn-primary font-bold" onClick={() => handleSetBest(document.getElementById('bestSelector').value)}>Set</button>
                  </div>
                  <button className="btn btn-secondary w-full font-bold" onClick={handleClearBest}>Clear Override</button>
                  {match?.bestBatsmanOverride && <p className="text-sm text-amber-700 mt-3 text-center font-bold">⭐ Manual override active</p>}
                </div>
              </div>
            </div>

            <div className="card p-6 bg-gradient-to-b from-gray-50 to-white">
              <h3 className="text-2xl font-bold mb-6 text-gray-800">Bowling Lineup</h3>
              <div className="space-y-4 mb-6">
                {innings?.bowling?.filter(b => b.isBowling).map(bowl => (
                  <div key={bowl.player?._id || bowl.player} className="flex items-center gap-4 p-4 bg-gradient-to-r from-gray-100 to-white rounded-xl border-2 border-gray-300 shadow-md hover:shadow-lg transition-all">
                    {bowl.player?.photo ? (
                      <img src={bowl.player.photo} alt={bowl.player.name} className="w-16 h-16 rounded-lg object-cover border-2 border-gray-700" />
                    ) : (
                      <div className="w-16 h-16 rounded-lg bg-gray-300" />
                    )}
                    <div className="flex-1">
                      <div className="font-bold text-lg text-gray-800">{bowl.player?.name || 'Bowler'}</div>
                      <div className="text-sm text-gray-600">{bowl.player?.role}</div>
                    </div>
                    <div className="text-right bg-white rounded-lg p-3 border border-gray-300">
                      <div className="font-mono text-2xl font-black text-purple-600">
                        {bowl.overs}.{(bowl.balls || 0) % 6}
                      </div>
                      <div className="text-xs text-gray-600 uppercase font-bold tracking-wide">Overs</div>
                      <div className="text-sm mt-2 text-gray-700 font-semibold">{bowl.maidens}-{bowl.runs}-{bowl.wickets}</div>
                      <div className="text-xs text-gray-600 uppercase font-bold tracking-wide">M-R-W</div>
                    </div>
                  </div>
                ))}
              </div>
              <div>
                <label className="label font-bold text-gray-800 mb-3">Change Bowler</label>
                <select className="input border-gray-400 bg-white" onChange={(e) => e.target.value && handleChangeBowler(e.target.value)}>
                  <option value="">Select new bowler</option>
                  {bowlingTeamPlayers.map(p => <option key={p._id} value={p._id}>{p.name}</option>)}
                </select>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ScoringPanel;
