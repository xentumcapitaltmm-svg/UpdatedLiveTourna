import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { subscribeToDocument, subscribeToCollection, tournamentsCol, teamsCol, matchResultsCol, standingsOverlaysCol } from '../../lib/firestore';
import { where } from '../../lib/firestore';
import type { Tournament, Team, MatchResult, SportType } from '../../types';
import { SPORT_CONFIGS } from '../../types';
import { computeLeaderboardBySport, computeCumulativeLeaderboard, type TeamStat, type CumulativeStat } from '../../lib/leaderboard';

interface StandingsOverlaySettings {
  activeSport: SportType | 'all';
  updatedAt?: string;
}

const SPORT_TABS: SportType[] = ['badminton', 'volleyball', 'table_tennis', 'tennis', 'squash', 'snooker', 'swimming', 'throwball', 'pickleball'];

export default function StandingsOverlayPage() {
  const { tournamentId } = useParams<{ tournamentId: string }>();
  const [searchParams] = useSearchParams();
  const sportParam = searchParams.get('sport') as SportType | 'all' | null;

  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [matchResults, setMatchResults] = useState<MatchResult[]>([]);
  const [overlaySettings, setOverlaySettings] = useState<StandingsOverlaySettings | null>(null);

  useEffect(() => {
    if (!tournamentId) return;
    const u1 = subscribeToDocument<Tournament>(tournamentsCol, tournamentId, setTournament);
    const u2 = subscribeToCollection<Team>(teamsCol, [where('tournamentId', '==', tournamentId)], setTeams);
    const u3 = subscribeToCollection<MatchResult>(matchResultsCol, [where('tournamentId', '==', tournamentId)], setMatchResults);
    const u4 = subscribeToDocument<StandingsOverlaySettings>(
      standingsOverlaysCol,
      tournamentId,
      setOverlaySettings
    );
    return () => { u1(); u2(); u3(); u4(); };
  }, [tournamentId]);

  // Determine active sport: URL param > Firestore controller > 'all'
  const activeSport: SportType | 'all' = sportParam ?? overlaySettings?.activeSport ?? 'all';

  const availableSports = SPORT_TABS.filter(s => tournament?.sports.includes(s));

  const sportStatsMap = new Map<SportType, TeamStat[]>();
  availableSports.forEach(sport => {
    sportStatsMap.set(sport, computeLeaderboardBySport(sport, teams, matchResults));
  });
  const cumulativeStats: CumulativeStat[] = computeCumulativeLeaderboard(sportStatsMap, teams);
  const sportStats: TeamStat[] = activeSport !== 'all' ? (sportStatsMap.get(activeSport) ?? []) : [];

  const rows = activeSport === 'all' ? cumulativeStats : sportStats;
  const cfg = activeSport !== 'all' ? SPORT_CONFIGS[activeSport] : null;

  function renderMedal(i: number) {
    if (i === 0) return '🥇';
    if (i === 1) return '🥈';
    if (i === 2) return '🥉';
    return null;
  }

  const sportLabel = cfg ? cfg.label.toUpperCase() : 'ALL SPORTS';
  const accentColor = cfg ? cfg.glowColor : '#00d4ff';
  const glowShadow = cfg ? `0 0 40px ${cfg.glowColor}50` : '0 0 40px rgba(0,212,255,0.3)';

  return (
    <div className="w-[1920px] h-[1080px] overflow-hidden relative" style={{ fontFamily: 'inherit', background: 'transparent' }}>

      {/* Background panel — bottom-right area */}
      <div
        className="absolute"
        style={{
          right: 40,
          top: 60,
          width: 560,
          bottom: 60,
          borderRadius: 24,
          background: 'rgba(5,10,25,0.92)',
          border: `1px solid ${accentColor}40`,
          boxShadow: `${glowShadow}, inset 0 0 60px rgba(0,0,0,0.5)`,
          backdropFilter: 'blur(20px)',
          overflow: 'hidden',
        }}
      >
        {/* Scanlines */}
        <div className="absolute inset-0 pointer-events-none" style={{
          backgroundImage: 'repeating-linear-gradient(0deg, rgba(0,0,0,0.04) 0px, rgba(0,0,0,0.04) 1px, transparent 1px, transparent 3px)',
          zIndex: 0,
        }} />

        {/* Glow strip top */}
        <div className="absolute top-0 left-0 right-0 h-0.5" style={{ background: `linear-gradient(to right, transparent, ${accentColor}, transparent)` }} />

        {/* Header */}
        <div className="relative z-10 px-6 pt-5 pb-4" style={{ borderBottom: `1px solid ${accentColor}25` }}>
          <div className="flex items-center justify-between">
            <div>
              <AnimatePresence mode="wait">
                <motion.p
                  key={activeSport}
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 8 }}
                  transition={{ duration: 0.3 }}
                  className="font-bebas tracking-[4px] text-2xl"
                  style={{ color: accentColor, textShadow: `0 0 20px ${accentColor}80` }}
                >
                  {sportLabel}
                </motion.p>
              </AnimatePresence>
              <p className="font-bebas tracking-widest text-sm mt-0.5" style={{ color: 'rgba(255,255,255,0.35)' }}>
                STANDINGS
              </p>
            </div>
            {tournament?.logo && (
              <img src={tournament.logo} alt="" className="w-10 h-10 object-contain rounded-xl opacity-80" />
            )}
          </div>

          {/* Column headers */}
          <div className="flex items-center mt-4 px-2">
            <div className="w-7 shrink-0" />
            <div className="flex-1" />
            <div className="flex gap-4 text-[10px] font-orbitron font-bold tracking-widest" style={{ color: 'rgba(255,255,255,0.3)' }}>
              <span className="w-6 text-center">P</span>
              <span className="w-6 text-center">W</span>
              <span className="w-6 text-center">L</span>
              <span className="w-12 text-right">PTS</span>
            </div>
          </div>
        </div>

        {/* Table rows */}
        <div className="relative z-10 px-4 py-2 space-y-1 overflow-hidden" style={{ maxHeight: 840 }}>
          <AnimatePresence mode="popLayout">
            {rows.slice(0, 10).map((row, i) => {
              const isAllSports = activeSport === 'all';
              const cum = isAllSports ? row as CumulativeStat : null;
              const sp = !isAllSports ? row as TeamStat : null;
              const teamName = cum ? cum.teamName : sp!.team.name;
              const teamLogo = cum ? cum.teamLogo : sp!.team.logo;
              const jerseyColor = cum ? cum.jerseyColor : sp!.team.jerseyColor;
              const played = cum ? cum.played : sp!.played;
              const wins = cum ? cum.wins : sp!.wins;
              const losses = cum ? cum.losses : sp!.losses;
              const pts = cum ? cum.totalPoints : sp!.totalPoints;
              const medal = renderMedal(i);
              const isTop3 = i < 3;

              return (
                <motion.div
                  key={cum ? cum.teamId : sp!.team.id}
                  layout
                  initial={{ opacity: 0, x: 40 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -40 }}
                  transition={{ duration: 0.35, delay: i * 0.04 }}
                  className="flex items-center gap-2 px-3 py-2 rounded-xl"
                  style={{
                    background: isTop3
                      ? `linear-gradient(to right, ${jerseyColor}18, transparent)`
                      : 'rgba(255,255,255,0.03)',
                    border: `1px solid ${isTop3 ? jerseyColor + '35' : 'rgba(255,255,255,0.05)'}`,
                  }}
                >
                  {/* Position */}
                  <div className="w-7 shrink-0 text-center">
                    {medal
                      ? <span className="text-base">{medal}</span>
                      : <span className="font-orbitron text-xs font-bold" style={{ color: 'rgba(255,255,255,0.3)' }}>{i + 1}</span>
                    }
                  </div>

                  {/* Logo / initial */}
                  {teamLogo
                    ? <img src={teamLogo} alt="" className="w-7 h-7 rounded-lg object-cover shrink-0" />
                    : <div className="w-7 h-7 rounded-lg flex items-center justify-center font-bebas text-sm shrink-0"
                        style={{ background: `${jerseyColor}25`, color: jerseyColor }}>{teamName.charAt(0)}</div>
                  }

                  {/* Name */}
                  <p className="flex-1 font-bebas tracking-wider text-base truncate" style={{ color: isTop3 ? '#ffffff' : 'rgba(255,255,255,0.7)' }}>
                    {teamName}
                  </p>

                  {/* Stats */}
                  <div className="flex gap-4 text-xs font-orbitron font-bold shrink-0">
                    <span className="w-6 text-center" style={{ color: 'rgba(255,255,255,0.5)' }}>{played}</span>
                    <span className="w-6 text-center text-green-400">{wins}</span>
                    <span className="w-6 text-center text-red-400">{losses}</span>
                    <span className="w-12 text-right text-lg" style={{ color: accentColor, textShadow: `0 0 10px ${accentColor}60` }}>{pts}</span>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>

          {rows.length === 0 && (
            <div className="flex items-center justify-center py-16">
              <p className="font-bebas text-lg tracking-widest" style={{ color: 'rgba(255,255,255,0.2)' }}>NO DATA YET</p>
            </div>
          )}
        </div>

        {/* Bottom glow strip */}
        <div className="absolute bottom-0 left-0 right-0 h-0.5" style={{ background: `linear-gradient(to right, transparent, ${accentColor}60, transparent)` }} />
      </div>
    </div>
  );
}
