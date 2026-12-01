import { NotificationService } from '../../services/notification.service';
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../../services/auth.service';
import { PolicyActionsModalComponent } from '../policy-actions-modal/policy-actions-modal.component';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

@Component({
  selector: 'app-mis-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, PolicyActionsModalComponent],
  templateUrl: './mis-dashboard.component.html',
  styleUrl: './mis-dashboard.component.css'
})
export class MisDashboardComponent implements OnInit {
  policies: any[] = [];
  pendingPolicies: any[] = [];
  updatedPolicies: any[] = [];
  filteredPolicies: any[] = [];
  searchTerm: string = '';
  loading: boolean = false;
  errorMessage: string = '';

  viewMode: 'pending' | 'updated' | 'pendingIssuance' = 'pending';
  pendingIssuancePolicies: any[] = [];
  selectedBranch: string = '';
  availableBranches: string[] = [];

  selectedPolicy: any = null; // For modal
  showPolicyActionsModal: boolean = false;

  constructor(private apiService: ApiService, private router: Router, private http: HttpClient, public authService: AuthService, private notificationService: NotificationService) { }

  canAccessPolicyActions(): boolean {
    const role = (this.authService.getCurrentUser()?.role || '').toUpperCase().replace('ROLE_', '');
    return role === 'MIS' || role === 'ADMIN';
  }

  openPolicyActionsModal(): void {
    if (!this.canAccessPolicyActions()) return;
    this.showPolicyActionsModal = true;
  }

  ngOnInit(): void {
    this.apiService.getBranches().subscribe(branches => {
      this.availableBranches = branches;
    });
    this.loadPolicies();
  }

  get canViewSensitiveInfo(): boolean {
    if (this.authService.hasRole('RENEWER')) {
      return false;
    }
    return this.authService.hasRole('ADMIN') ||
      this.authService.hasRole('MIS') ||
      this.authService.hasRole('POLICY_ISSUANCE') ||
      this.authService.hasRole('POLICY ISSUANCE');
  }

  loadPolicies(): void {
    this.loading = true;
    
    // Fetch both serviced history and pending issuance concurrently
    import('rxjs').then(({ forkJoin }) => {
      forkJoin({
        history: this.apiService.getServicedHistory(this.selectedBranch),
        issuance: this.apiService.getPendingIssuancePolicies(this.selectedBranch)
      }).subscribe({
        next: (data) => {
          this.policies = data.history;
          
          // Split history data based on businessType presence
          this.pendingPolicies = data.history.filter((p: any) => !p.businessType);
          this.updatedPolicies = data.history.filter((p: any) => p.businessType);
          
          // Pending issuance policies
          this.pendingIssuancePolicies = data.issuance;

          this.applyFilter();
          this.loading = false;
        },
        error: (err) => {
          console.error('Error loading MIS data', err);
          this.errorMessage = 'Failed to load MIS data.';
          this.loading = false;
        }
      });
    });
  }

  toggleView(mode: 'pending' | 'updated' | 'pendingIssuance'): void {
    this.viewMode = mode;
    this.searchTerm = ''; // Clear search on toggle? Or keep it? Let's clear for clarity.
    this.applyFilter();
  }

  // Date filters
  filterStartDate: string = '';
  filterEndDate: string = '';

  filterPolicies(): void {
    this.applyFilter();
  }

  applyFilter(): void {
    let source = this.pendingPolicies;
    if (this.viewMode === 'updated') source = this.updatedPolicies;
    if (this.viewMode === 'pendingIssuance') source = this.pendingIssuancePolicies;

    const lowerTerm = (this.searchTerm || '').toLowerCase();
    
    // Parse filter dates (setting start to 00:00:00 and end to 23:59:59)
    let startD: Date | null = null;
    let endD: Date | null = null;
    if (this.filterStartDate) {
      startD = new Date(this.filterStartDate);
      startD.setHours(0, 0, 0, 0);
    }
    if (this.filterEndDate) {
      endD = new Date(this.filterEndDate);
      endD.setHours(23, 59, 59, 999);
    }

    this.filteredPolicies = source.filter(policy => {
      // 1. Search filter
      let matchesSearch = true;
      if (lowerTerm) {
        matchesSearch = !!(
          policy.policyNumber?.toLowerCase().includes(lowerTerm) ||
          policy.customer?.firstName?.toLowerCase().includes(lowerTerm) ||
          policy.customer?.lastName?.toLowerCase().includes(lowerTerm) ||
          policy.insuranceName?.toLowerCase().includes(lowerTerm) ||
          policy.vehicleRegNo?.toLowerCase().includes(lowerTerm)
        );
      }

      // 2. Date filter (issued date)
      let matchesDate = true;
      if (startD || endD) {
        // Fallbacks for what might be considered "issued date"
        const issueDateStr = policy.policyIssueDate || policy.policyStartDate || policy.paymentDate;
        if (issueDateStr) {
          const pDate = new Date(issueDateStr);
          if (startD && pDate < startD) matchesDate = false;
          if (endD && pDate > endD) matchesDate = false;
        } else {
          // If no date and user is filtering by date, exclude it
          matchesDate = false;
        }
      }

      return matchesSearch && matchesDate;
    });
  }

  logout(): void {
    this.apiService.logout();
    this.router.navigate(['/login']);
  }

  // Edit Mode Logic
  isEditing: boolean = false;

  toggleEditMode(): void {
    if (this.isEditing) {
      // Cancel edit - reset selectedPolicy to original state?
      // Since we bound directly, we might need to reload or keep it simple.
      // For now, simple toggle. Ideally we would clone.
      this.isEditing = false;
    } else {
      this.isEditing = true;
    }
  }

  savePolicyChanges(): void {
    if (!this.selectedPolicy) return;

    this.apiService.updatePolicy(this.selectedPolicy.id, this.selectedPolicy).subscribe({
      next: (updatedPolicy) => {
        this.notificationService.showSuccessToast('Policy details updated successfully!');
        this.selectedPolicy = updatedPolicy; // Update view
        this.isEditing = false;
        this.loadPolicies(); // Refresh list to show updates in grid if any
      },
      error: (err) => {
        console.error('Error updating policy:', err);
        this.notificationService.showErrorModal('Failed to update policy details.');
      }
    });
  }

  // Document Viewing Logic
  viewDetails(policy: any): void {
    this.selectedPolicy = policy;
    this.isEditing = false; // Reset edit mode on open

    // Fetch fresh data
    this.apiService.getPolicyById(policy.id).subscribe({
      next: (freshPolicy) => {
        this.selectedPolicy = freshPolicy;
        console.log('MIS Dashboard: Policy refreshed from server');
      },
      error: (err) => console.error('Error refreshing policy in MIS Dashboard:', err)
    });
  }

  downloadPaymentProof(policyId: number): void {
    this.apiService.downloadPaymentProof(policyId).subscribe({
      next: (blob: Blob) => {
        const url = window.URL.createObjectURL(blob);
        window.open(url, '_blank');
      },
      error: (err) => this.notificationService.showErrorModal('Could not load payment proof or no document exists.')
    });
  }

  downloadPolicyDocument(policyId: number): void {
    this.apiService.downloadPolicyDocument(policyId).subscribe({
      next: (blob: Blob) => {
        const url = window.URL.createObjectURL(blob);
        window.open(url, '_blank');
      },
      error: (err) => this.notificationService.showErrorModal('Could not load policy document or no document exists.')
    });
  }

  getDocumentsByTeam(team: string): any[] {
    if (!this.selectedPolicy || !this.selectedPolicy.teamDocuments) {
      return [];
    }
    const target = (team || '').trim().toUpperCase();
    return this.selectedPolicy.teamDocuments.filter((doc: any) => {
      const docTeam = (doc.uploadedByTeam || '').trim().toUpperCase();
      const docType = (doc.documentType || '').trim().toUpperCase();
      return docTeam === target || docType === `${target}_DOCUMENT` || docType.startsWith(target) || docType.includes(target);
    });
  }

  getOtherTeamDocuments(): any[] {
    if (!this.selectedPolicy || !this.selectedPolicy.teamDocuments) {
      return [];
    }
    const knownTeams = ['RENEWER', 'CLAIMS', 'SALES', 'UNDERWRITING'];
    return this.selectedPolicy.teamDocuments.filter((doc: any) => {
      const docTeam = (doc.uploadedByTeam || '').trim().toUpperCase();
      const docType = (doc.documentType || '').trim().toUpperCase();
      return !knownTeams.some(k => docTeam === k || docType === `${k}_DOCUMENT` || docType.startsWith(k) || docType.includes(k));
    });
  }

  canDeleteDocument(doc: any, team?: string): boolean {
    if (!doc) return false;
    if (this.authService.isAdmin() || this.authService.hasRole('ADMIN')) return true;

    const currentUser = (this.authService.getCurrentUser()?.username || '').trim().toLowerCase();
    const uploader = (doc.uploadedByUsername || '').trim().toLowerCase();
    if (currentUser && uploader && currentUser === uploader) {
      return true;
    }

    const docTeam = (team || doc.uploadedByTeam || doc.documentType || '').toUpperCase();
    if (docTeam.includes('CLAIM') && this.authService.hasRole('CLAIMS_MANAGER')) {
      return true;
    }
    if (docTeam.includes('UNDERWRIT') && this.authService.hasRole('UNDERWRITING_MANAGER')) {
      return true;
    }
    if (docTeam.includes('SALE') && this.authService.hasRole('SALES_MANAGER')) {
      return true;
    }
    if (docTeam.includes('RENEW') && (this.authService.hasRole('RENEWER_MANAGER') || this.authService.isAdmin())) {
      return true;
    }

    return false;
  }

  viewTeamDocument(docId: number): void {
    this.apiService.downloadTeamDocument(docId).subscribe({
      next: (blob: Blob) => {
        const url = window.URL.createObjectURL(blob);
        window.open(url, '_blank');
        setTimeout(() => window.URL.revokeObjectURL(url), 10000);
      },
      error: (err: any) => {
        console.error('Failed to view document:', err);
        this.notificationService.showErrorModal('Failed to view document.');
      }
    });
  }

  async deleteTeamDocument(docId: number) {
    if (await this.notificationService.confirmAction('Delete this document?')) {
      this.apiService.deleteTeamDocument(docId).subscribe({
        next: () => {
          this.notificationService.showSuccessToast('Document deleted.');
          if (this.selectedPolicy && this.selectedPolicy.teamDocuments) {
            this.selectedPolicy.teamDocuments = this.selectedPolicy.teamDocuments.filter((d: any) => d.id !== docId);
          }
        },
        error: (err) => {
          console.error('Error deleting document:', err);
          const msg = err.status === 403
            ? 'Access denied: Only the uploader, their team manager, or an admin can delete this document.'
            : (err.error?.message || 'Error deleting document');
          this.notificationService.showErrorModal(msg);
        }
      });
    }
  }

  // --- Export Logic ---
  
  getFormattedExportData(): any[] {
    return this.filteredPolicies.map((p, index) => ({
      'Sr. No.': index + 1,
      'FY': p.policyEndDate ? new Date(p.policyEndDate).getFullYear() : (new Date().getFullYear()),
      'Customer Name': p.customer ? `${p.customer.firstName || ''} ${p.customer.lastName || ''}`.trim() : '',
      'DOB': p.customer?.dob || '',
      'Contact No': p.customer?.phone || '',
      'Email ID': p.customer?.email || '',
      'Policy No': p.policyNumber || '',
      'Insurance Type': p.type || '',
      'Insurer Name': p.insuranceName || '',
      'Policy Start Date': p.policyStartDate || '',
      'Policy End Date': p.policyEndDate || '',
      'Renewal Due date': p.expiryDate || '',
      'Product Name': p.productName || '',
      'Amount': p.amount || '',
      'Premium': p.netPremium || p.amount || '',
      'RM Name': p.rmName || '',
      'Associate name': p.associateName || '',
      'Associate Code': p.associateCode || '',
      'Address 1': p.customer?.address || '',
      'City': p.customer?.city || '',
      'State': p.customer?.state || '',
      'Pin Code': '', // not in db
      'Car/RegNo': p.vehicleRegNo || '',
      'Model Name': p.vehicleModel || '',
      'Mgf Year': '', // not in db explicitly 
      'Billing Frequency': p.customer?.billingFrequency || '',
      'PPT': '', // not in db
      'PT': '', // not in db
      'Payment Date': p.paymentDate || ''
    }));
  }

  exportToExcel(): void {
    if (!this.filteredPolicies || this.filteredPolicies.length === 0) {
      this.notificationService.showErrorModal('No records to export in the current view.');
      return;
    }

    const data = this.getFormattedExportData();
    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Policies');

    // Generate buffer and save
    XLSX.writeFile(workbook, `MIS_Export_${this.viewMode}_${new Date().toISOString().split('T')[0]}.xlsx`);
  }

  exportToPDF(): void {
    if (!this.filteredPolicies || this.filteredPolicies.length === 0) {
      this.notificationService.showErrorModal('No records to export in the current view.');
      return;
    }

    const data = this.getFormattedExportData();
    // Use a larger page size (a3 or a2) to comfortably fit 29 columns without extreme squishing
    const doc = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a2'
    });
    
    // Add a title
    const title = `MIS Dashboard Report - ${this.viewMode.toUpperCase()}`;
    doc.setFontSize(16);
    doc.text(title, 14, 15);
    doc.setFontSize(10);
    doc.text(`Generated on: ${new Date().toLocaleDateString()}`, 14, 22);

    // Prepare table data
    const headers = Object.keys(data[0]);
    const body = data.map(row => Object.values(row).map(v => v !== null && v !== undefined ? String(v) : ''));

    autoTable(doc, {
      head: [headers],
      body: body,
      startY: 28,
      styles: { fontSize: 7, cellPadding: 1, overflow: 'linebreak' },
      headStyles: { fillColor: [63, 81, 181] },
      columnStyles: {
        5: { cellWidth: 25 }, // Email
        6: { cellWidth: 30 }, // Policy No
        18: { cellWidth: 45 }, // Address
        2: { cellWidth: 25 }, // Customer Name
        12: { cellWidth: 20 }  // Product Name
      },
      margin: { top: 25, left: 5, right: 5 }
    });

    doc.save(`MIS_Export_${this.viewMode}_${new Date().toISOString().split('T')[0]}.pdf`);
  }

  getTeamDisplayName(team: string): string {
    if (!team) return '';
    const upper = team.toUpperCase();
    if (upper === 'CLAIMS') return 'Claims Team';
    if (upper === 'SALES') return 'Sales Team';
    if (upper === 'UNDERWRITING') return 'Underwriting Team';
    if (upper === 'RENEWER') return 'Renewer';
    return team + ' Team';
  }
}
