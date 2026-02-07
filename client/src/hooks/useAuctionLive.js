import { useEffect, useState } from 'react';
import { useSocket } from '../context/SocketContext';

export function useAuctionLive(tournamentId, isPublicOverlay = false) {
  const { joinAuction, leaveAuction, on, off } = useSocket();
  const [auction, setAuction] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchInitial = async () => {
      try {
        // Use public overlay endpoint if on overlay page
        const endpoint = isPublicOverlay 
          ? `/api/auctions/overlay/${tournamentId}`
          : `/api/auctions/tournament/${tournamentId}`;
        
        const res = await fetch(endpoint);
        if (!res.ok) throw new Error('Failed to fetch auction');
        const data = await res.json();
        setAuction(data.data);
      } catch (e) {
        console.error('Auction fetch error:', e);
        setAuction(null);
      } finally {
        setLoading(false);
      }
    };

    fetchInitial();
    joinAuction(tournamentId);

    // Real-time bid updates
    const bidHandler = (data) => {
      setAuction(prev => 
        prev ? {
          ...prev,
          currentPlayerEntry: {
            ...prev.currentPlayerEntry,
            currentBid: data.amount,
            currentBidder: data.team
          }
        } : prev
      );
    };

    // Player change
    const playerChangeHandler = (data) => {
      setAuction(data);
    };

    on('auction:bid', bidHandler);
    on('auction:playerChange', playerChangeHandler);
    on('auction:sold', fetchInitial);
    on('auction:unsold', fetchInitial);

    return () => {
      leaveAuction(tournamentId);
      off('auction:bid', bidHandler);
      off('auction:playerChange', playerChangeHandler);
      off('auction:sold', fetchInitial);
      off('auction:unsold', fetchInitial);
    };
  }, [tournamentId, isPublicOverlay]);

  return { auction, loading };
}
