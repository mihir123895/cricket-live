import { useEffect, useState } from 'react';
import { teamAPI, tournamentAPI } from '../../services/api';
import { Plus, Edit, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';

const ManageTeams = () => {
  const [teams, setTeams] = useState([]);
  const [tournaments, setTournaments] = useState([]);
  const [selectedTournament, setSelectedTournament] = useState('');
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({ name: '', shortName: '', tournament: '', primaryColor: '#1e40af' });

  useEffect(() => { tournamentAPI.getAll().then(res => setTournaments(res.data.data)); }, []);
  useEffect(() => { if (selectedTournament) fetchTeams(); }, [selectedTournament]);

  const fetchTeams = async () => {
    setLoading(true);
    try { const res = await teamAPI.getByTournament(selectedTournament); setTeams(res.data.data); }
    catch (error) { toast.error('Failed to fetch teams'); }
    finally { setLoading(false); }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await teamAPI.create({ ...formData, tournament: selectedTournament });
      toast.success('Team created');
      setShowForm(false); setFormData({ name: '', shortName: '', tournament: '', primaryColor: '#1e40af' });
      fetchTeams();
    } catch (error) { toast.error(error.response?.data?.error || 'Failed to create team'); }
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this team?')) return;
    try { await teamAPI.delete(id); toast.success('Team deleted'); fetchTeams(); }
    catch (error) { toast.error(error.response?.data?.error || 'Failed to delete'); }
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">Manage Teams</h1>
        {selectedTournament && <button onClick={() => setShowForm(true)} className="btn btn-primary"><Plus className="w-4 h-4 mr-2" />Add Team</button>}
      </div>

      <div className="card p-4 mb-6">
        <label className="label">Select Tournament</label>
        <select className="input max-w-md" value={selectedTournament} onChange={(e) => setSelectedTournament(e.target.value)}>
          <option value="">-- Select Tournament --</option>
          {tournaments.map(t => <option key={t._id} value={t._id}>{t.name} ({t.season})</option>)}
        </select>
      </div>

      {showForm && (
        <div className="card p-6 mb-6">
          <h2 className="font-semibold mb-4">Add Team</h2>
          <form onSubmit={handleSubmit} className="grid md:grid-cols-2 gap-4">
            <div><label className="label">Team Name</label><input className="input" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} required /></div>
            <div><label className="label">Short Name (3-5 chars)</label><input className="input" maxLength={5} value={formData.shortName} onChange={(e) => setFormData({ ...formData, shortName: e.target.value.toUpperCase() })} required /></div>
            <div><label className="label">Primary Color</label><input type="color" className="input h-10" value={formData.primaryColor} onChange={(e) => setFormData({ ...formData, primaryColor: e.target.value })} /></div>
            <div className="md:col-span-2 flex gap-2"><button type="submit" className="btn btn-primary">Create</button><button type="button" onClick={() => setShowForm(false)} className="btn btn-secondary">Cancel</button></div>
          </form>
        </div>
      )}

      {selectedTournament && (
        <div className="card overflow-hidden">
          {loading ? <div className="p-8 text-center">Loading...</div> : teams.length > 0 ? (
            <table className="table">
              <thead><tr><th>Team</th><th>Short</th><th>Players</th><th>Budget</th><th>Actions</th></tr></thead>
              <tbody>
                {teams.map((team) => (
                  <tr key={team._id}>
                    <td className="flex items-center"><div className="w-8 h-8 rounded mr-3" style={{ backgroundColor: team.primaryColor }}></div>{team.name}</td>
                    <td>{team.shortName}</td>
                    <td>{team.squad?.length || 0}</td>
                    <td>₹{((team.budget?.remaining || 0) / 10000000).toFixed(2)} Cr</td>
                    <td><button onClick={() => handleDelete(team._id)} className="p-2 hover:bg-red-100 rounded text-red-600"><Trash2 className="w-4 h-4" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <div className="p-8 text-center text-gray-500">No teams yet</div>}
        </div>
      )}
    </div>
  );
};

export default ManageTeams;
