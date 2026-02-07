import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { tournamentAPI, auctionAPI } from '../../services/api';
import { Plus, Edit, Trash2, Play, Gavel, ExternalLink, Target } from 'lucide-react';
import toast from 'react-hot-toast';

const ManageTournaments = () => {
  const navigate = useNavigate();
  const [tournaments, setTournaments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [actionLoading, setActionLoading] = useState(null);
  const [formData, setFormData] = useState({
    name: '', shortName: '', season: '', startDate: '',
    'config.numberOfTeams': 8, 'config.budgetPerTeam': 10000000, 'config.matchFormat': 'T20'
  });

  useEffect(() => { fetchTournaments(); }, []);

  const fetchTournaments = async () => {
    try {
      const res = await tournamentAPI.getAll({ limit: 50 });
      setTournaments(res.data.data);
    } catch (error) {
      toast.error('Failed to fetch tournaments');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const data = {
        name: formData.name, shortName: formData.shortName, season: formData.season, startDate: formData.startDate,
        config: { numberOfTeams: parseInt(formData['config.numberOfTeams']), budgetPerTeam: parseInt(formData['config.budgetPerTeam']), matchFormat: formData['config.matchFormat'] }
      };
      if (editingId) {
        await tournamentAPI.update(editingId, data);
        toast.success('Tournament updated');
      } else {
        await tournamentAPI.create(data);
        toast.success('Tournament created');
      }
      setShowForm(false); setEditingId(null);
      setFormData({ name: '', shortName: '', season: '', startDate: '', 'config.numberOfTeams': 8, 'config.budgetPerTeam': 10000000, 'config.matchFormat': 'T20' });
      fetchTournaments();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to save tournament');
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Are you sure?')) return;
    try {
      await tournamentAPI.delete(id);
      toast.success('Tournament deleted');
      fetchTournaments();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to delete');
    }
  };

  const handleStatusChange = async (id, newStatus) => {
    try {
      await tournamentAPI.updateStatus(id, newStatus);
      toast.success('Status updated');
      fetchTournaments();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to update status');
    }
  };

  // Initialize and start auction
  const handleStartAuction = async (tournamentId) => {
    if (!confirm('This will initialize the auction and set the tournament to Auction Live status. Continue?')) return;
    
    setActionLoading(tournamentId);
    try {
      // First, initialize the auction
      await auctionAPI.initialize(tournamentId);
      toast.success('Auction initialized successfully!');
      
      // Then start the auction
      await auctionAPI.start(tournamentId);
      toast.success('Auction started! Redirecting to auction control...');
      
      // Redirect to auction control page
      setTimeout(() => {
        navigate(`/admin/auction/${tournamentId}`);
      }, 1000);
      
      fetchTournaments();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to start auction');
    } finally {
      setActionLoading(null);
    }
  };

  // Go to auction control panel
  const handleGoToAuction = (tournamentId) => {
    navigate(`/admin/auction/${tournamentId}`);
  };

  // Start matches phase
  const handleStartMatches = async (tournamentId) => {
    if (!confirm('This will start the matches phase. Continue?')) return;
    
    setActionLoading(tournamentId);
    try {
      await tournamentAPI.updateStatus(tournamentId, 'matches_live');
      toast.success('Matches phase started!');
      fetchTournaments();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to start matches');
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">Manage Tournaments</h1>
        <button onClick={() => { setShowForm(true); setEditingId(null); }} className="btn btn-primary"><Plus className="w-4 h-4 mr-2" />Add Tournament</button>
      </div>

      {showForm && (
        <div className="card p-6 mb-6">
          <h2 className="font-semibold mb-4">{editingId ? 'Edit' : 'Create'} Tournament</h2>
          <form onSubmit={handleSubmit} className="grid md:grid-cols-2 gap-4">
            <div><label className="label">Name</label><input className="input" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} required /></div>
            <div><label className="label">Short Name</label><input className="input" value={formData.shortName} onChange={(e) => setFormData({ ...formData, shortName: e.target.value })} /></div>
            <div><label className="label">Season</label><input className="input" value={formData.season} onChange={(e) => setFormData({ ...formData, season: e.target.value })} required /></div>
            <div><label className="label">Start Date</label><input type="date" className="input" value={formData.startDate} onChange={(e) => setFormData({ ...formData, startDate: e.target.value })} required /></div>
            <div><label className="label">Teams</label><input type="number" className="input" value={formData['config.numberOfTeams']} onChange={(e) => setFormData({ ...formData, 'config.numberOfTeams': e.target.value })} /></div>
            <div><label className="label">Budget per Team</label><input type="number" className="input" value={formData['config.budgetPerTeam']} onChange={(e) => setFormData({ ...formData, 'config.budgetPerTeam': e.target.value })} /></div>
            <div><label className="label">Format</label><select className="input" value={formData['config.matchFormat']} onChange={(e) => setFormData({ ...formData, 'config.matchFormat': e.target.value })}><option value="T10">T10</option><option value="T20">T20</option><option value="ODI">ODI</option></select></div>
            <div className="md:col-span-2 flex gap-2"><button type="submit" className="btn btn-primary">Save</button><button type="button" onClick={() => setShowForm(false)} className="btn btn-secondary">Cancel</button></div>
          </form>
        </div>
      )}

      <div className="card overflow-hidden">
        {loading ? <div className="p-8 text-center">Loading...</div> : (
          <table className="table">
            <thead><tr><th>Name</th><th>Season</th><th>Status</th><th>Teams</th><th>Quick Actions</th><th></th></tr></thead>
            <tbody>
              {tournaments.map((t) => (
                <tr key={t._id}>
                  <td className="font-medium">{t.name}</td>
                  <td>{t.season}</td>
                  <td>
                    <span className={`badge ${
                      t.status === 'matches_live' ? 'badge-success' : 
                      t.status === 'auction_live' ? 'badge-warning' : 
                      t.status === 'completed' ? 'badge-primary' :
                      'badge-gray'
                    }`}>
                      {t.status.replace('_', ' ')}
                    </span>
                  </td>
                  <td>{t.teams?.length || 0}</td>
                  <td>
                    <div className="flex gap-2">
                      {/* Setup phase - can start auction */}
                      {t.status === 'setup' && (
                        <button 
                          onClick={() => handleStartAuction(t._id)} 
                          disabled={actionLoading === t._id}
                          className="btn btn-warning text-xs py-1 px-3 flex items-center"
                        >
                          {actionLoading === t._id ? (
                            <span className="animate-spin w-3 h-3 border-2 border-white border-t-transparent rounded-full mr-1" />
                          ) : (
                            <Gavel className="w-3 h-3 mr-1" />
                          )}
                          Start Auction
                        </button>
                      )}
                      
                      {/* Auction live - go to auction control */}
                      {t.status === 'auction_live' && (
                        <button 
                          onClick={() => handleGoToAuction(t._id)} 
                          className="btn btn-warning text-xs py-1 px-3 flex items-center"
                        >
                          <Gavel className="w-3 h-3 mr-1" />
                          Auction Control
                        </button>
                      )}
                      
                      {/* After auction - start matches */}
                      {t.status === 'auction_live' && (
                        <button 
                          onClick={() => handleStartMatches(t._id)} 
                          disabled={actionLoading === t._id}
                          className="btn btn-success text-xs py-1 px-3 flex items-center"
                        >
                          <Play className="w-3 h-3 mr-1" />
                          Start Matches
                        </button>
                      )}
                      
                      {/* Matches live - go to matches */}
                      {t.status === 'matches_live' && (
                        <button 
                          onClick={() => navigate(`/admin/matches?tournament=${t._id}`)} 
                          className="btn btn-success text-xs py-1 px-3 flex items-center"
                        >
                          <Target className="w-3 h-3 mr-1" />
                          Manage Matches
                        </button>
                      )}
                    </div>
                  </td>
                  <td>
                    <div className="flex gap-1">
                      <button 
                        onClick={() => { 
                          setEditingId(t._id); 
                          setFormData({ 
                            name: t.name, 
                            shortName: t.shortName || '', 
                            season: t.season, 
                            startDate: t.startDate?.split('T')[0], 
                            'config.numberOfTeams': t.config?.numberOfTeams || 8, 
                            'config.budgetPerTeam': t.config?.budgetPerTeam || 10000000, 
                            'config.matchFormat': t.config?.matchFormat || 'T20' 
                          }); 
                          setShowForm(true); 
                        }} 
                        className="p-2 hover:bg-gray-100 rounded"
                        title="Edit tournament"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => handleDelete(t._id)} 
                        className="p-2 hover:bg-red-100 rounded text-red-600"
                        title="Delete tournament"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default ManageTournaments;
