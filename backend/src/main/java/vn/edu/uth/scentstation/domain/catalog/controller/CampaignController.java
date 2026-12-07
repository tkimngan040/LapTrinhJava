package vn.edu.uth.scentstation.domain.catalog.controller;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.uth.scentstation.domain.catalog.dto.CampaignResponse;
import vn.edu.uth.scentstation.domain.catalog.dto.CreateCampaignRequest;
import vn.edu.uth.scentstation.domain.catalog.dto.UpdateCampaignStatusRequest;
import vn.edu.uth.scentstation.domain.catalog.service.CampaignService;

import java.util.List;

@RestController
@RequestMapping("/api/campaigns")
public class CampaignController {

    private final CampaignService campaignService;

    public CampaignController(CampaignService campaignService) {
        this.campaignService = campaignService;
    }

    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public List<CampaignResponse> listCampaigns(@RequestParam(required = false) Long brandId) {
        return campaignService.listCampaigns(brandId);
    }

    @GetMapping("/{id}")
    @PreAuthorize("isAuthenticated()")
    public CampaignResponse getCampaign(@PathVariable Long id) {
        return campaignService.getCampaign(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
    public CampaignResponse createCampaign(@Valid @RequestBody CreateCampaignRequest request) {
        return campaignService.createCampaign(request);
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN')")
    public CampaignResponse updateStatus(
            @PathVariable Long id,
            @Valid @RequestBody UpdateCampaignStatusRequest request
    ) {
        return campaignService.updateStatus(id, request.status());
    }
}
