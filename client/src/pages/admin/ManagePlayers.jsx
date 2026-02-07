import { useEffect, useState, useRef } from 'react';
import { playerAPI, tournamentAPI, reportAPI } from '../../services/api';
import { Plus, Upload, Trash2, Camera, User, X, Download, FileText } from 'lucide-react';
import toast from 'react-hot-toast';

const ManagePlayers = () => {
  const [players, setPlayers] = useState([]);
  const [tournaments, setTournaments] = useState([]);
  const [selectedTournament, setSelectedTournament] = useState('');
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({ name: '', role: 'BAT', category: 'C', basePrice: 500000 });
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => { tournamentAPI.getAll().then(res => setTournaments(res.data.data)); }, []);
  useEffect(() => { if (selectedTournament) fetchPlayers(); }, [selectedTournament]);

  // Download players PDF
  const handleDownloadPDF = async () => {
    if (!selectedTournament) return;
    
    setDownloading(true);
    try {
      const response = await reportAPI.getPlayersReport(selectedTournament);
      const blob = new Blob([response.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const tournament = tournaments.find(t => t._id === selectedTournament);
      link.download = `players-${tournament?.shortName || 'tournament'}-${Date.now()}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      toast.success('Players PDF downloaded!');
    } catch (error) {
      toast.error('Failed to download PDF');
      console.error(error);
    } finally {
      setDownloading(false);
    }
  };

  const fetchPlayers = async () => {
    setLoading(true);
    try { const res = await playerAPI.getByTournament(selectedTournament, { limit: 100 }); setPlayers(res.data.data); }
    catch (error) { toast.error('Failed to fetch players'); }
    finally { setLoading(false); }
  };

  const handlePhotoChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        toast.error('Photo must be less than 5MB');
        return;
      }
      if (!file.type.startsWith('image/')) {
        toast.error('Please select an image file');
        return;
      }
      setPhotoFile(file);
      const reader = new FileReader();
      reader.onloadend = () => setPhotoPreview(reader.result);
      reader.readAsDataURL(file);
    }
  };

  const clearPhoto = () => {
    setPhotoFile(null);
    setPhotoPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      // First create the player
      const res = await playerAPI.create({ ...formData, tournament: selectedTournament });
      const playerId = res.data.data._id;
      
      // Then upload photo if selected
      if (photoFile) {
        const photoFormData = new FormData();
        photoFormData.append('photo', photoFile);
        try {
          await playerAPI.uploadPhoto(playerId, photoFormData);
        } catch (photoError) {
          console.error('Photo upload failed:', photoError);
          toast.error('Player created but photo upload failed');
        }
      }
      
      toast.success('Player added successfully');
      setShowForm(false);
      setFormData({ name: '', role: 'BAT', category: 'C', basePrice: 500000 });
      clearPhoto();
      fetchPlayers();
    } catch (error) { 
      toast.error(error.response?.data?.error || 'Failed to add player'); 
    } finally {
      setSubmitting(false);
    }
  };

  const handleBulkUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await playerAPI.bulkUpload(selectedTournament, formData);
      toast.success(`${res.data.data.created} players imported`);
      fetchPlayers();
    } catch (error) { toast.error('Failed to import'); }
    e.target.value = '';
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this player?')) return;
    try { await playerAPI.delete(id); toast.success('Player deleted'); fetchPlayers(); }
    catch (error) { toast.error(error.response?.data?.error || 'Failed to delete'); }
  };

  const formatPrice = (amt) => amt >= 100000 ? `₹${(amt / 100000).toFixed(1)}L` : `₹${amt.toLocaleString()}`;

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">Manage Players</h1>
        {selectedTournament && (
          <div className="flex gap-2 flex-wrap">
            <button 
              onClick={handleDownloadPDF} 
              disabled={downloading || players.length === 0}
              className="btn btn-success"
            >
              {downloading ? (
                <span className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full mr-2" />
              ) : (
                <Download className="w-4 h-4 mr-2" />
              )}
              Download PDF
            </button>
            <label className="btn btn-secondary cursor-pointer">
              <Upload className="w-4 h-4 mr-2" />Import CSV
              <input type="file" accept=".csv" onChange={handleBulkUpload} className="hidden" />
            </label>
            <button onClick={() => setShowForm(true)} className="btn btn-primary">
              <Plus className="w-4 h-4 mr-2" />Add Player
            </button>
          </div>
        )}
      </div>

      <div className="card p-4 mb-6">
        <label className="label">Select Tournament</label>
        <select className="input max-w-md" value={selectedTournament} onChange={(e) => setSelectedTournament(e.target.value)}>
          <option value="">-- Select Tournament --</option>
          {tournaments.map(t => <option key={t._id} value={t._id}>{t.name}</option>)}
        </select>
      </div>

      {showForm && (
        <div className="card p-6 mb-6">
          <h3 className="text-lg font-semibold mb-4">Add New Player</h3>
          <form onSubmit={handleSubmit}>
            <div className="grid md:grid-cols-5 gap-4">
              {/* Photo Upload */}
              <div className="md:col-span-1">
                <label className="label">Profile Photo</label>
                <div className="flex flex-col items-center">
                  <div 
                    className="relative w-24 h-24 rounded-full bg-gray-100 border-2 border-dashed border-gray-300 flex items-center justify-center overflow-hidden cursor-pointer hover:border-primary-500 transition-colors"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {photoPreview ? (
                      <>
                        <img src={photoPreview} alt="Preview" className="w-full h-full object-cover" />
                        <button 
                          type="button"
                          onClick={(e) => { e.stopPropagation(); clearPhoto(); }}
                          className="absolute top-0 right-0 bg-red-500 text-white rounded-full p-1 hover:bg-red-600"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </>
                    ) : (
                      <div className="text-center">
                        <Camera className="w-8 h-8 text-gray-400 mx-auto" />
                        <span className="text-xs text-gray-500 mt-1">Add Photo</span>
                      </div>
                    )}
                  </div>
                  <input 
                    ref={fileInputRef}
                    type="file" 
                    accept="image/*" 
                    onChange={handlePhotoChange} 
                    className="hidden" 
                  />
                  <p className="text-xs text-gray-500 mt-2 text-center">Max 5MB<br/>JPG, PNG</p>
                </div>
              </div>
              
              {/* Player Details */}
              <div className="md:col-span-4 grid md:grid-cols-4 gap-4">
                <div className="md:col-span-2">
                  <label className="label">Player Name *</label>
                  <input 
                    className="input" 
                    placeholder="Enter player name"
                    value={formData.name} 
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })} 
                    required 
                  />
                </div>
                <div>
                  <label className="label">Role</label>
                  <select className="input" value={formData.role} onChange={(e) => setFormData({ ...formData, role: e.target.value })}>
                    <option value="BAT">Batsman</option>
                    <option value="BOWL">Bowler</option>
                    <option value="AR">All-rounder</option>
                    <option value="WK">Wicket-keeper</option>
                  </select>
                </div>
                <div>
                  <label className="label">Category</label>
                  <select className="input" value={formData.category} onChange={(e) => setFormData({ ...formData, category: e.target.value })}>
                    <option value="A">A (Premium)</option>
                    <option value="B">B (Standard)</option>
                    <option value="C">C (Base)</option>
                  </select>
                </div>
                <div>
                  <label className="label">Base Price (₹)</label>
                  <input 
                    type="number" 
                    className="input" 
                    placeholder="500000"
                    value={formData.basePrice} 
                    onChange={(e) => setFormData({ ...formData, basePrice: parseInt(e.target.value) || 0 })} 
                  />
                </div>
                <div>
                  <label className="label">Batting Style</label>
                  <select className="input" value={formData.battingStyle || ''} onChange={(e) => setFormData({ ...formData, battingStyle: e.target.value })}>
                    <option value="">Select</option>
                    <option value="right_hand">Right Hand</option>
                    <option value="left_hand">Left Hand</option>
                  </select>
                </div>
                <div>
                  <label className="label">Bowling Style</label>
                  <select className="input" value={formData.bowlingStyle || ''} onChange={(e) => setFormData({ ...formData, bowlingStyle: e.target.value })}>
                    <option value="">Select</option>
                    <option value="right_arm_fast">Right Arm Fast</option>
                    <option value="left_arm_fast">Left Arm Fast</option>
                    <option value="right_arm_medium">Right Arm Medium</option>
                    <option value="left_arm_medium">Left Arm Medium</option>
                    <option value="right_arm_spin">Right Arm Spin</option>
                    <option value="left_arm_spin">Left Arm Spin</option>
                    <option value="none">None</option>
                  </select>
                </div>
              </div>
            </div>
            
            <div className="flex gap-2 mt-6 pt-4 border-t">
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? 'Adding...' : 'Add Player'}
              </button>
              <button type="button" onClick={() => { setShowForm(false); clearPhoto(); }} className="btn btn-secondary">
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {selectedTournament && (
        <div className="card overflow-hidden">
          {loading ? <div className="p-8 text-center">Loading...</div> : players.length > 0 ? (
            <table className="table">
              <thead><tr><th>Player</th><th>Role</th><th>Category</th><th>Base Price</th><th>Status</th><th>Team</th><th></th></tr></thead>
              <tbody>
                {players.map((p) => (
                  <tr key={p._id}>
                    <td>
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center overflow-hidden flex-shrink-0">
                          {p.photo ? (
                            <img src={p.photo} alt={p.name} className="w-full h-full object-cover" />
                          ) : (
                            <User className="w-5 h-5 text-gray-400" />
                          )}
                        </div>
                        <span className="font-medium">{p.name}</span>
                      </div>
                    </td>
                    <td><span className="badge badge-primary">{p.role}</span></td>
                    <td><span className="badge badge-gray">Cat {p.category}</span></td>
                    <td>{formatPrice(p.basePrice)}</td>
                    <td><span className={`badge ${p.status === 'sold' ? 'badge-success' : p.status === 'unsold' ? 'badge-danger' : 'badge-gray'}`}>{p.status}</span></td>
                    <td>{p.team?.shortName || '-'}</td>
                    <td><button onClick={() => handleDelete(p._id)} className="p-2 hover:bg-red-100 rounded text-red-600"><Trash2 className="w-4 h-4" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <div className="p-8 text-center text-gray-500">No players yet</div>}
        </div>
      )}
    </div>
  );
};

export default ManagePlayers;
